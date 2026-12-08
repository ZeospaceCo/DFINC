using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;

namespace Zeospace.DeskPlus.Approval.DAL
{
    public class FormRevision : Zeospace.DeskPlus.Base.ApplicationFrameworks.Helper.Base.BaseDAL
    {
        public class Attachment
        {
            public string FileName { get; set; }
            public string FilePath { get; set; }
            public string FileType { get; set; }
            public string FileGUID { get; set; }
            public long FileLength { get; set; }
        }

        public List<Dictionary<string, object>> Get(int companyID, int formID)
        {
            var result = new List<Dictionary<string, object>>();
            using (var connection = new SqlConnection(ConnSolution(companyID)))
            using (var command = new SqlCommand(@"SELECT RevisionID, RevNo, RevisionDate, Contents, WriteUserName, FileName, FileLength
FROM dbo.DP_APP_FormRevision WHERE CompanyID=@CompanyID AND FormID=@FormID ORDER BY RevisionID", connection))
            {
                command.Parameters.Add("@CompanyID", SqlDbType.Int).Value = companyID;
                command.Parameters.Add("@FormID", SqlDbType.Int).Value = formID;
                connection.Open();
                using (var reader = command.ExecuteReader())
                    while (reader.Read())
                        result.Add(new Dictionary<string, object> {
                            { "id", reader.GetInt32(0) }, { "revNo", reader.GetString(1) },
                            { "date", reader.GetDateTime(2).ToString("yyyy-MM-dd") },
                            { "contents", reader.GetString(3) }, { "creator", reader.GetString(4) },
                            { "fileName", reader.IsDBNull(5) ? "" : reader.GetString(5) },
                            { "fileSize", reader.IsDBNull(6) ? 0L : reader.GetInt64(6) }
                        });
            }
            return result;
        }

        public Attachment GetAttachment(int companyID, int formID, int id)
        {
            using (var connection = new SqlConnection(ConnSolution(companyID)))
            using (var command = new SqlCommand(@"SELECT FileName, FileGUID, FileLength, FilePath, FileType FROM dbo.DP_APP_FormRevision
WHERE CompanyID=@CompanyID AND FormID=@FormID AND RevisionID=@ID", connection))
            {
                command.Parameters.Add("@CompanyID", SqlDbType.Int).Value = companyID;
                command.Parameters.Add("@FormID", SqlDbType.Int).Value = formID;
                command.Parameters.Add("@ID", SqlDbType.Int).Value = id;
                connection.Open();
                using (var reader = command.ExecuteReader())
                {
                    if (!reader.Read() || reader.IsDBNull(1)) return null;
                    return new Attachment { FileName = reader.GetString(0), FileGUID = reader.GetString(1), FileLength = reader.GetInt64(2),
                        FilePath = reader.IsDBNull(3) ? null : reader.GetString(3), FileType = reader.IsDBNull(4) ? null : reader.GetString(4) };
                }
            }
        }

        // Lock the row while changing file metadata and return the obsolete attachment after commit.
        public Attachment Save(int companyID, int formID, int id, string revNo, DateTime date, string contents, int userID, string userName,
            bool delete, Attachment attachment, bool removeFile)
        {
            string sql = delete
                ? "DELETE dbo.DP_APP_FormRevision WHERE CompanyID=@CompanyID AND FormID=@FormID AND RevisionID=@ID"
                : id > 0
                    ? @"UPDATE dbo.DP_APP_FormRevision SET RevNo=@RevNo, RevisionDate=@Date, Contents=@Contents,
ModifyUserID=@UserID, ModifyUserName=@UserName, ModifyDate=GETDATE(),
FilePath=CASE WHEN @ChangeFile=1 THEN @FilePath ELSE FilePath END,
FileType=CASE WHEN @ChangeFile=1 THEN @FileType ELSE FileType END,
FileName=CASE WHEN @ChangeFile=1 THEN @FileName ELSE FileName END,
FileGUID=CASE WHEN @ChangeFile=1 THEN @FileGUID ELSE FileGUID END,
FileLength=CASE WHEN @ChangeFile=1 THEN @FileLength ELSE FileLength END
WHERE CompanyID=@CompanyID AND FormID=@FormID AND RevisionID=@ID"
                    : @"INSERT dbo.DP_APP_FormRevision (CompanyID, FormID, RevNo, RevisionDate, Contents, WriteUserID, WriteUserName, FileName, FileGUID, FileLength, FilePath, FileType)
VALUES (@CompanyID, @FormID, @RevNo, @Date, @Contents, @UserID, @UserName, @FileName, @FileGUID, @FileLength, @FilePath, @FileType)";
            using (var connection = new SqlConnection(ConnSolution(companyID)))
            using (var command = new SqlCommand(sql, connection))
            {
                command.Parameters.Add("@CompanyID", SqlDbType.Int).Value = companyID;
                command.Parameters.Add("@FormID", SqlDbType.Int).Value = formID;
                command.Parameters.Add("@ID", SqlDbType.Int).Value = id;
                command.Parameters.Add("@RevNo", SqlDbType.NVarChar, 50).Value = revNo;
                command.Parameters.Add("@Date", SqlDbType.Date).Value = date;
                command.Parameters.Add("@Contents", SqlDbType.NVarChar, 2000).Value = contents;
                command.Parameters.Add("@UserID", SqlDbType.Int).Value = userID;
                command.Parameters.Add("@UserName", SqlDbType.NVarChar, 200).Value = userName;
                command.Parameters.Add("@FilePath", SqlDbType.NVarChar, 1000).Value = attachment == null ? (object)DBNull.Value : attachment.FilePath;
                command.Parameters.Add("@FileType", SqlDbType.NVarChar, 5).Value = attachment == null ? (object)DBNull.Value : attachment.FileType;
                command.Parameters.Add("@ChangeFile", SqlDbType.Bit).Value = removeFile || attachment != null;
                command.Parameters.Add("@FileName", SqlDbType.NVarChar, 500).Value = attachment == null ? (object)DBNull.Value : attachment.FileName;
                command.Parameters.Add("@FileGUID", SqlDbType.VarChar, 50).Value = attachment == null ? (object)DBNull.Value : attachment.FileGUID;
                command.Parameters.Add("@FileLength", SqlDbType.BigInt).Value = attachment == null ? (object)DBNull.Value : attachment.FileLength;
                connection.Open();
                using (var transaction = connection.BeginTransaction())
                {
                    command.Transaction = transaction;
                    Attachment oldFile = null;
                    if (id > 0)
                    {
                        command.CommandText = @"SELECT FileGUID, FilePath FROM dbo.DP_APP_FormRevision WITH (UPDLOCK, HOLDLOCK)
WHERE CompanyID=@CompanyID AND FormID=@FormID AND RevisionID=@ID";
                        using (var reader = command.ExecuteReader())
                        {
                            if (!reader.Read()) throw new DBConcurrencyException("The form revision no longer exists.");
                            if (!reader.IsDBNull(0))
                            {
                                oldFile = new Attachment
                                {
                                    FileGUID = reader.GetString(0),
                                    FilePath = reader.IsDBNull(1) ? null : reader.GetString(1)
                                };
                            }
                        }
                    }
                    command.CommandText = sql;
                    if (command.ExecuteNonQuery() != 1) throw new DBConcurrencyException("The form revision could not be changed.");
                    transaction.Commit();
                    return delete || removeFile || attachment != null ? oldFile : null;
                }
            }
        }
    }
}
