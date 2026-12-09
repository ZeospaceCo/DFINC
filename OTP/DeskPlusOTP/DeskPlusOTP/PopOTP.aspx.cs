using System;
using System.Collections.Generic;
using System.Data.SqlClient;
using System.Data;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Web;
using System.Web.UI;
using System.Web.UI.WebControls;
using System.Windows.Controls;
using System.Windows.Input;
using OtpNet;
using QRCoder;
using System.Runtime.Remoting.Messaging;
using System.Xml.Linq;
using System.Runtime.Remoting.Contexts;
using static System.Net.WebRequestMethods;
using System.ComponentModel.Design;
using System.Text.RegularExpressions;

namespace DeskPlusOTP
{
    public partial class PopOTP : System.Web.UI.Page
    {
        private string decryString = string.Empty;
        public string rtn = string.Empty;
        public string companyID = string.Empty;
        public string loginID = string.Empty;
        public string StatusMessage { get; private set; }

        protected void Page_Load(object sender, EventArgs e)
        {
            if (!IsPostBack)
            {
                SetDecryptString();
                LoadParam();
                CheckRegistration();
            }
        }

        private void CheckRegistration()
        {
            int accountCompanyID;
            if (!int.TryParse(companyID, out accountCompanyID) || string.IsNullOrWhiteSpace(loginID))
            {
                StatusMessage = "로그인 정보를 확인한 뒤 다시 시도해주세요.";
                return;
            }

            string registeredSecret;
            try
            {
                registeredSecret = new WsOTP().GetRegisteredSecret(accountCompanyID, loginID);
            }
            catch (Exception ex)
            {
                WsException.WriteException("CheckRegistration : " + ex);
                StatusMessage = "OTP 등록 상태를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.";
                return;
            }

            if (registeredSecret == null)
            {
                StatusMessage = "OTP 서비스에서 계정을 확인하지 못했습니다. 관리자에게 문의해주세요.";
            }
            else if (string.IsNullOrWhiteSpace(registeredSecret))
            {
                Response.Redirect("OTP.aspx?p=" + HttpUtility.UrlEncode(GetParm("p", "")), false);
                Context.ApplicationInstance.CompleteRequest();
            }
        }

        /// <summary>
        /// 
        /// </summary>
        private void LoadParam()
        {
            companyID = GetDecryptParam("cID", "0");
            loginID = GetDecryptParam("lID", "");
        } 


        /// <summary>
        /// 
        /// </summary>
        /// <param name="_parmName"></param>
        /// <param name="_errorReturn"></param>
        /// <returns></returns>
        protected string GetParm(string _parmName, string _errorReturn)
        {
            try
            {
                return ((string)(Request.Params[_parmName] ?? _errorReturn) == "") ? _errorReturn : (string)(Request.Params[_parmName] ?? _errorReturn);
            }
            catch
            {
                return (Request.Params[_parmName] != null) ? Convert.ToString(Request.Params[_parmName]) : Convert.ToString(_errorReturn);
            }
        }

        private void SetDecryptString()
        {
            string param = GetParm("p", "!NULL");
            if (!string.IsNullOrEmpty(param) && param != "!NULL")
            {
                param = Server.UrlDecode(param);
                decryString = DecryptString(param);
                decryString = Server.UrlDecode(decryString);
            }
        }

        /// <summary>
        /// 
        /// </summary>
        /// <param name="_keyName"></param>
        /// <param name="_errorReturn"></param>
        /// <returns></returns>
        protected string GetDecryptParam(string _keyName, string _errorReturn)
        {
            if (!string.IsNullOrEmpty(decryString))
            {
                return GetParmforParameter(decryString, _keyName, _errorReturn);
            }

            return _errorReturn;
        }

        public static string DecryptString(string _data)
        {
            if (String.IsNullOrEmpty(_data)) return "!NULL";

            try
            {
                _data = _data.Replace("~plus~", "+");
                return System.Text.Encoding.UTF8.GetString(System.Convert.FromBase64String(_data));
            }
            catch
            {
                return "!NULL";
            }
        }

        public static string GetParmforParameter(string _querystring, string _parmName, string _errorReturn)
        {
            try
            {
                if (string.IsNullOrEmpty(_querystring) || _querystring == "!NULL") return _errorReturn;
                string response = String.Empty;

                _querystring = _querystring.Replace("&amp;", "~@~dp~@~");

                string[] pairs = _querystring.Split('&');
                Dictionary<string, string> dic = new Dictionary<string, string>();
                string tmpPair = String.Empty;
                foreach (string pair in pairs)
                {
                    if (String.IsNullOrEmpty(pair)) continue;

                    tmpPair = pair.Replace("~@~dp~@~", "&");

                    string[] paramvalue = tmpPair.Split('=');

                    if (dic.ContainsKey(paramvalue[0]) == false)
                    {
                        if (paramvalue.Length > 2) paramvalue[1] = tmpPair.Substring(tmpPair.IndexOf('=') + 1).Trim();

                        paramvalue[1] = paramvalue[1].Replace("＆", "&").Replace("＝", "=");

                        dic.Add(paramvalue[0], paramvalue[1]);
                    }
                }

                if (dic.ContainsKey(_parmName)) response = dic[_parmName];

                return (!string.IsNullOrEmpty(response)) ? response : _errorReturn;
            }
            catch (Exception ex)
            {
                return "";
            }
        }

    }
}
