using System;
using System.Configuration;
using System.Data;
using System.Data.SqlClient;

namespace Zeospace.DeskPlus.Account.Web.Base
{
    internal static class OtpRegistration
    {
        internal static bool Exists(int companyID, string loginID)
        {
            using (var connection = CreateConnection())
            {
                connection.Open();
                return FindRegisteredUserID(connection, companyID, loginID).HasValue;
            }
        }

        internal static bool Reset(int companyID, string loginID)
        {
            using (var connection = CreateConnection())
            {
                connection.Open();
                int? userID = FindRegisteredUserID(connection, companyID, loginID);
                if (!userID.HasValue) return false;

                using (var command = new SqlCommand("DP_ACC_User_DelOTP", connection))
                {
                    command.CommandType = CommandType.StoredProcedure;
                    command.Parameters.Add("@CompanyID", SqlDbType.Int).Value = companyID;
                    command.Parameters.Add("@UserID", SqlDbType.Int).Value = userID.Value;
                    command.ExecuteNonQuery();
                }

                return !FindRegisteredUserID(connection, companyID, loginID).HasValue;
            }
        }

        private static SqlConnection CreateConnection()
        {
            var settings = ConfigurationManager.ConnectionStrings["SQLConnSolution"];
            if (settings == null || string.IsNullOrWhiteSpace(settings.ConnectionString))
            {
                throw new ConfigurationErrorsException("SQLConnSolution is missing from the DeskPlusEIP configuration.");
            }

            return new SqlConnection(settings.ConnectionString);
        }

        private static int? FindRegisteredUserID(SqlConnection connection, int companyID, string loginID)
        {
            const string query = @"SELECT UserID
FROM DP_ACC_User
WHERE CompanyID = @CompanyID AND LogInID = @LogInID AND NULLIF(LTRIM(RTRIM(OTP)), '') IS NOT NULL";

            using (var command = new SqlCommand(query, connection))
            {
                command.Parameters.Add("@CompanyID", SqlDbType.Int).Value = companyID;
                command.Parameters.Add("@LogInID", SqlDbType.NVarChar, 50).Value = loginID;

                var result = command.ExecuteScalar();
                return result == null ? (int?)null : Convert.ToInt32(result);
            }
        }
    }
}
