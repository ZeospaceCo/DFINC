using System;
using System.Collections.Generic;
using System.Data;
using System.Globalization;
using System.IO;
using System.Text;
using System.Web;
using System.Web.Script.Serialization;
using System.Web.SessionState;
using Zeospace.DeskPlus.Base.ApplicationFrameworks.Exceptions;
using Zeospace.DeskPlus.Base.ApplicationFrameworks.Helper;

namespace Zeospace.DeskPlus.Approval.Web.Admin.FormGeneration
{
    public class RevisionFile : Base.BaseWSApproval, IHttpHandler, IRequiresSessionState
    {
        public bool IsReusable { get { return false; } }
        public const int MaxFileBytes = 20 * 1024 * 1024;

        public RevisionFile()
        {
            ResourceName = "Zeospace.DeskPlus.Approval.Web.Resource.GlobalString.string";
            AssemblyName = typeof(RevisionFile).Assembly;
        }

        public void ProcessRequest(HttpContext context)
        {
            var response = context.Response;
            response.Cache.SetCacheability(HttpCacheability.NoCache);
            response.Cache.SetNoStore();
            response.TrySkipIisCustomErrors = true;
            bool download = context.Request.HttpMethod == "GET";
            string operation = download ? nameof(Download) : nameof(Save);
            int formID = 0, id = 0;
            try
            {
                if (!IsAdmin) throw new HttpException(403, GetResource("FormRevisionAdminRequired"));
                if (!download && context.Request.HttpMethod != "POST") throw new HttpException(405, GetResource("FormRevisionUnsupportedRequest"));
                var values = download ? context.Request.QueryString : context.Request.Form;
                if (!download && (context.Session["FormRevisionToken"] == null ||
                    !String.Equals(values["token"], (string)context.Session["FormRevisionToken"], StringComparison.Ordinal)))
                    throw new HttpException(403, GetResource("FormRevisionRefreshAndRetry"));
                if (!download && values["delete"] == "1") operation = "Delete";
                if (!Int32.TryParse(values["formID"], out formID) || formID <= 0 ||
                    !Int32.TryParse(values["id"], out id) || id < 0 ||
                    new DAL.Form().GetForm(CurrentUserInfo.CompanyID, formID).Count == 0)
                    throw new ArgumentException(GetResource("FormRevisionInvalidRecord"));
                if (download) Download(context, formID, id);
                else Save(context, formID, id);
            }
            catch (HttpException ex)
            {
                int status = ex.GetHttpCode();
                if (status == 404 || status >= 500) LogError(operation, formID, id, ex);
                Error(context, status, ex.Message);
            }
            catch (ArgumentException ex) { Error(context, 400, ex.Message); }
            catch (DBConcurrencyException) { Error(context, 409, GetResource("FormRevisionChanged")); }
            catch (Exception ex)
            {
                LogError(operation, formID, id, ex);
                Error(context, 500, GetResource("FormRevisionRequestFailed"));
            }
        }

        private void Save(HttpContext context, int formID, int id)
        {
            var values = context.Request.Form;
            bool delete = values["delete"] == "1";
            bool removeFile = values["removeFile"] == "1";
            string revNo = (values["revNo"] ?? "").Trim();
            string contents = (values["contents"] ?? "").Trim();
            DateTime date = DateTime.Today;
            if (delete && id == 0) throw new ArgumentException(GetResource("FormRevisionInvalidRecord"));
            if (!delete)
            {
                if (revNo.Length == 0) throw new ArgumentException(GetResource("FormRevisionNumberRequired"));
                if (revNo.Length > 50) throw new ArgumentException(GetResource("FormRevisionNumberLength"));

                string revisionDate = (values["date"] ?? "").Trim();
                if (revisionDate.Length == 0) throw new ArgumentException(GetResource("FormRevisionDateRequired"));
                if (!DateTime.TryParseExact(revisionDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out date))
                    throw new ArgumentException(GetResource("FormRevisionDateInvalid"));

                if (contents.Length == 0) throw new ArgumentException(GetResource("NeedContents"));
                if (contents.Length > 2000) throw new ArgumentException(GetResource("FormRevisionContentsLength"));
            }
            string root = StorageVirtualPath();
            DAL.FormRevision.Attachment attachment = null;
            string newVirtualPath = null;
            try
            {
                if (!delete && context.Request.Files.Count > 0)
                {
                    if (context.Request.Files.Count != 1 || context.Request.Files["file"] == null)
                        throw new ArgumentException(GetResource("FormRevisionAttachmentCount"));
                    var file = context.Request.Files["file"];
                    ValidateFile(file.FileName, file.ContentLength, file.InputStream);
                    string formDirectory = FormStorageVirtualPath(root, formID);
                    attachment = new DAL.FormRevision.Attachment {
                        FileName = Path.GetFileName(file.FileName), FileLength = file.ContentLength,
                        FilePath = formDirectory, FileType = Path.GetExtension(file.FileName).ToLowerInvariant(),
                        FileGUID = Guid.NewGuid().ToString() + Path.GetExtension(file.FileName).ToLowerInvariant()
                    };
                    EnsureStorage(context, root, formDirectory);
                    newVirtualPath = formDirectory + attachment.FileGUID;
                    file.SaveAs(context.Server.MapPath(newVirtualPath));
                }
                var oldFile = new DAL.FormRevision().Save(CurrentUserInfo.CompanyID, formID, id, revNo, date, contents,
                    CurrentUserInfo.UserID, CurrentUserInfo.Name, delete, attachment, removeFile);
                newVirtualPath = null; // The committed row now owns the new file.
                Cleanup(context, AttachmentVirtualPath(root, formID, oldFile), formID, id);
            }
            finally
            {
                Cleanup(context, newVirtualPath, formID, id);
            }
            context.Response.ContentType = "application/json";
            context.Response.Write("{\"ok\":true}");
        }

        private void ValidateFile(string fileName, int contentLength, Stream stream)
        {
            string name = Path.GetFileName(fileName);
            if (String.IsNullOrEmpty(name) || name.Length > 500 || name.IndexOfAny(new[] { '\r', '\n', '\0' }) >= 0)
                throw new ArgumentException(GetResource("FormRevisionInvalidFileName"));
            if (contentLength <= 0 || contentLength > MaxFileBytes)
                throw new ArgumentException(GetResource("FormRevisionInvalidFileSize"));
            string extension = Path.GetExtension(name).ToLowerInvariant();
            byte[] header = new byte[8];
            int read = stream.Read(header, 0, header.Length);
            stream.Position = 0;
            bool valid = extension == ".pdf" ? read >= 5 && Encoding.ASCII.GetString(header, 0, 5) == "%PDF-"
                : extension == ".png" ? read == 8 && BitConverter.ToString(header) == "89-50-4E-47-0D-0A-1A-0A"
                : (extension == ".jpg" || extension == ".jpeg") && read >= 3 && header[0] == 255 && header[1] == 216 && header[2] == 255;
            if (!valid) throw new ArgumentException(GetResource("FormRevisionInvalidFileType"));
        }

        private string StorageVirtualPath()
        {
            string root = AppSettingHelper.GetAppSetting(AppSettingType.CONFIG, "BaseFileDirectory", "/DeskPlusEIP/FileData/");
            return root.TrimEnd('/') + "/" + CurrentUserInfo.CompanyID.ToString(CultureInfo.InvariantCulture) + "/Approval/FormRevision/";
        }

        private static string FormStorageVirtualPath(string root, int formID)
        {
            return root + formID.ToString(CultureInfo.InvariantCulture) + "/";
        }

        private static void EnsureStorage(HttpContext context, string root, string formDirectory)
        {
            string directory = context.Server.MapPath(root);
            Directory.CreateDirectory(directory);
            // The root web.config also protects the per-form subdirectories.
            string config = Path.Combine(directory, "web.config");
            if (!File.Exists(config))
                File.WriteAllText(config, "<?xml version=\"1.0\"?><configuration><system.webServer><handlers><clear /></handlers></system.webServer></configuration>", Encoding.UTF8);
            Directory.CreateDirectory(context.Server.MapPath(formDirectory));
        }

        private static string AttachmentVirtualPath(string root, int formID, DAL.FormRevision.Attachment file)
        {
            if (file == null || String.IsNullOrEmpty(file.FilePath) ||
                !System.Text.RegularExpressions.Regex.IsMatch(file.FileGUID ?? "", @"\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(pdf|png|jpg|jpeg)\z"))
                return null;

            string recordedDirectory = file.FilePath.TrimEnd('/');
            string formDirectory = FormStorageVirtualPath(root, formID);
            if (String.Equals(recordedDirectory, formDirectory.TrimEnd('/'), StringComparison.OrdinalIgnoreCase))
                return formDirectory + file.FileGUID;
            return null;
        }

        private static void Cleanup(HttpContext context, string virtualPath, int formID, int id)
        {
            if (String.IsNullOrEmpty(virtualPath)) return;
            try { File.Delete(context.Server.MapPath(virtualPath)); }
            catch (Exception ex) { LogError(nameof(Cleanup), formID, id, ex); }
        }

        private static void LogError(string operation, int formID, int id, Exception exception)
        {
            AppException.WriteException($"FormRevision.{operation} (FormID={formID}, RevisionID={id}): {exception}");
        }

        private void Download(HttpContext context, int formID, int id)
        {
            var file = new DAL.FormRevision().GetAttachment(CurrentUserInfo.CompanyID, formID, id);
            string virtualPath = AttachmentVirtualPath(StorageVirtualPath(), formID, file);
            if (virtualPath == null || !File.Exists(context.Server.MapPath(virtualPath)))
                throw new HttpException(404, GetResource("FormRevisionAttachmentNotFound"));
            var parameters = new Dictionary<string, string> {
                { "filePath", virtualPath }, { "fileName", file.FileName },
                { "formID", formID.ToString(CultureInfo.InvariantCulture) },
                { "formRevisionID", id.ToString(CultureInfo.InvariantCulture) }
            };
            string encrypted = GetEncryptParam(Zeospace.DeskPlus.Base.ApplicationFrameworks.Helper.WebComponent.Utility.GetParameterDic(parameters));
            context.Response.Redirect("/DeskPlusEIP/Common/DownLoad/DownLoad.aspx?p=" + encrypted, false);
            context.ApplicationInstance.CompleteRequest();
        }

        private static void Error(HttpContext context, int status, string message)
        {
            context.Response.Clear();
            context.Response.StatusCode = status;
            context.Response.ContentType = "application/json";
            context.Response.ContentEncoding = Encoding.UTF8;
            context.Response.Write(new JavaScriptSerializer().Serialize(new { ok = false, message = message }));
        }
    }
}
