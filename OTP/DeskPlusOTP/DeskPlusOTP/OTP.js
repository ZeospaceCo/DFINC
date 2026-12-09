OTP = {}

$(function () {
    $(document).ready(function () {

        $("#btnOTP").click(function (e) {
            e.preventDefault();
            OTP.UpdOTP();
        });

        $("#tbRandom").keydown(function (e) {
            if (e.keyCode == 13) {
                e.preventDefault();
                OTP.UpdOTP();
            }
        });

    });
});


/**************************************************************************************************************/
OTP.UpdOTP = function () {

    var random = $("#tbRandom").val();

    if (loginID == "") {
        alert("아이디를 입력해주세요");
        return;
    }

    if (random != "") {
        var url = "WsOTP.asmx/UpdOTP";
        var data = "{companyID : '" + companyID + "',loginID : '" + loginID + "',random : '" + random + "',base32Secret : '" + base32Secret + "'}";
        var success = eval("OTP.SuccessOTP");
        AjaxService(url, data, success);
    }
    else {
        alert("OTP 6자리를 입력하세요");
    }    
}

OTP.SuccessOTP = function (data, status) {

    if (data.d == "1") {
        if (window.frameElement && window.frameElement.id === "zeoModalIfrm") {
            window.parent.disablePopup();
        }
        else {
            alert("등록이 완료되었습니다");
            window.close();
        }
    }
    else if (data.d == "3") {
        alert("OTP 등록을 완료하지 못했습니다. 잠시 후 다시 시도해주세요.");
    }
    else {
        alert("입력값이 일치하지 않습니다");
    }
}
