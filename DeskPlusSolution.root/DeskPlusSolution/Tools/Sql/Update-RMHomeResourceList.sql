-- Run in the database configured for SQLConnSolution.
UPDATE dbo.DP_QUERY
SET qryvalue = N'
SELECT resource.CompanyID, resource.ListID, resource.Title, resource.IconName, manager.MManyName
FROM dbo.DP_RM_List AS resource
OUTER APPLY (
    SELECT TOP (1) accountUser.ManyName AS MManyName
    FROM dbo.DP_RM_ListUser AS listUser
    INNER JOIN dbo.DP_ACC_User AS accountUser
        ON accountUser.CompanyID = listUser.CompanyID
       AND accountUser.UserID = listUser.ManagerUserID
    WHERE listUser.CompanyID = resource.CompanyID
      AND listUser.ListID = resource.ListID
      AND listUser.Gubun = ''1''
    ORDER BY listUser.ManagerUserID
) AS manager
WHERE resource.CompanyID = @CompanyID
  AND resource.ActiveUse = 1
ORDER BY resource.Title, resource.ListID'
WHERE Category = 'RESOURCEMANAGER'
  AND qryid = 'QRY_RM_Reserve_SelWeList';
