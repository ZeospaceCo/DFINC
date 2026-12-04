using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;
using System.Web.Services;
using Zeospace.DeskPlus.Base.ApplicationFrameworks.Exceptions;
using Zeospace.DeskPlus.Base.ApplicationFrameworks.Helper;
using DateHelpers = Zeospace.DeskPlus.Base.ApplicationFrameworks.Helper.WebComponent.DateHelper;
using System.Text.RegularExpressions;
using System.Data;
using System.Collections.Specialized;
using System.Text;
using System.Collections;
using System.IO;
using Zeospace.DeskPlus.Base.ApplicationFrameworks.Helper.WebComponent;

namespace Zeospace.DeskPlus.Approval.Web.Ws.Admin.FormGeneration
{
    /// <summary>
    /// ModSetting의 요약 설명입니다.
    /// </summary>
    [WebService(Namespace = "http://tempuri.org/")]
    [WebServiceBinding(ConformsTo = WsiProfiles.BasicProfile1_1)]
    [System.ComponentModel.ToolboxItem(false)]
    // ASP.NET AJAX를 사용하여 스크립트에서 이 웹 서비스를 호출하려면 다음 줄의 주석 처리를 제거합니다. 
    [System.Web.Script.Services.ScriptService]
    public class ModSetting : Base.BaseWSApproval
    {
        #region GET
        /// <summary>
        /// 직접연동호출명-중복체크
        /// </summary>
        /// <param name="p"></param>
        /// <returns></returns>
        [WebMethod(EnableSession = true)]
        [System.Web.Script.Services.ScriptMethod(UseHttpGet = false)]
        public int GetNickName(string p)
        {
            if (IsAdmin == false) return 0;

            SetDecryptString(p);
            string nickName = GetDecryptParam("nickName", "");

            DAL.Form fDal = new DAL.Form();
            return fDal.GetNickName(CurrentUserInfo.CompanyID, nickName);
        }
        #endregion

        #region SET
        [WebMethod(EnableSession = true)]
        public List<Dictionary<string, object>> GetRevisions(string p)
        {
            ResourceName = "Zeospace.DeskPlus.Approval.Web.Resource.GlobalString.string";
            AssemblyName = typeof(ModSetting).Assembly;
            if (!IsAdmin) throw new UnauthorizedAccessException(GetResource("FormRevisionAdminRequired"));
            SetDecryptString(p);
            int formID = GetDecryptParam("formID", "0").ToNumber<int>();
            if (formID <= 0)
                throw new ArgumentException(GetResource("FormRevisionInvalidRecord"));

            int companyID = CurrentUserInfo.CompanyID;
            try
            {
                if (new DAL.Form().GetForm(companyID, formID).Count > 0)
                    return new DAL.FormRevision().Get(companyID, formID);
            }
            catch (Exception ex)
            {
                AppException.WriteException($"FormRevision.GetRevisions (CompanyID={companyID}, FormID={formID}): {ex}");
                throw;
            }
            throw new ArgumentException(GetResource("FormRevisionInvalidRecord"));
        }

        
        #endregion
    }
}
