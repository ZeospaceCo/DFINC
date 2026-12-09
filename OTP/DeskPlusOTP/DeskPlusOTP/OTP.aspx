<%@ Page Language="C#" AutoEventWireup="true" CodeBehind="OTP.aspx.cs" Inherits="DeskPlusOTP.OTP" %>

<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
	<meta name="robots" content="noindex">
    <title>구글 OTP 등록</title>
    <link rel="stylesheet" type="text/css" href="/DeskPlusEIP/Design/C/Css/DeskPlusEIPBase.css"/><link rel="stylesheet" type="text/css" href="/DeskPlusEIP/Design/C1/Css/DeskPlusEIPBase.css"/>
    <script type="text/javascript" src="/DeskPlusEIP/Html/Js/jQuery/jquery.js"></script>
    <script type="text/javascript" src="/DeskPlusEIP/Html/Js/jQuery/jquery.common.js"></script>
    <script type="text/javascript" >
        var companyID = "<%=companyID%>";
        var loginID = "<%=loginID%>";
        var base32Secret = "<%=base32Secret%>";

    </script>
    <script type="text/javascript" src="OTP.js?v=6"></script>
</head>
<body>  
    <form id="form1" runat="server">
    <div class="layer_popup">
    <div class="inside" id="otpModalContent" data-modal-width="550" style="box-sizing:border-box; min-height:0; height:auto;">
        <div class="popup_header">
            <h1>구글 OTP 등록</h1>
        </div>
        <div class="dotLine"></div>
        <div class="popup_layout_style3" style="min-height:300px;height:295px;">
            <table class="table_typeB" border="0" style="width:98%;" > 
		    <caption></caption>
		    <colgroup>
                <col width="120px" />
                <col />
		    </colgroup>
		    <tbody>
            <tr>
                <th></th>
                <td><img id="ddd" src="<%=ImgQR %>" width="160" height="160" /></td>
            </tr>
            <tr>
                <th>설정키</th>
                <td id="totp" style="overflow-wrap:anywhere;" runat="server"></td>
            </tr>
            <tr>
                <th>OTP 6자리</th>
                <td><asp:TextBox ID="tbRandom" TabIndex="1" class="form-control" runat="server" placeholder="6자리 입력"></asp:TextBox></td>
            </tr>
            <tr>
                <th>OTP 등록</th>
                <td><input type="button" value="OTP등록" id="btnOTP" class="btn btn-lg btn-primary btn-block" /></td>
             </tr>
            </tbody>
            </table>
        </div>
    </div>    
    </div>
    </form>
</body>
</html>
