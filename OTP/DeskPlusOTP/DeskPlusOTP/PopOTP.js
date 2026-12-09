PopOTP = {}

$(function () {
    $(document).ready(function () {

        $("#btnOTP").click(function (e) {
            e.preventDefault();
            PopOTP.ConfirmOTP();
        });

        $("#tbRandom").keydown(function (e) {
            if (e.keyCode == 13) {
                e.preventDefault();
                PopOTP.ConfirmOTP();
            }
        });
    });
});


/**************************************************************************************************************/
PopOTP.ConfirmOTP = function () {

    var random = $("#tbRandom").val();

    if (random != "") {
        var url = "WsOTP.asmx/ConfirmGetOTP";
        var data = "{companyID : '" + companyID + "',loginID : '" + loginID + "',random : '" + random + "'}";
        var success = eval("PopOTP.SuccessOTP");
        AjaxService(url, data, success);
    }
    else {
        alert("OTP 6자리를 입력하세요");
    }
}

PopOTP.SuccessOTP = function (data, status) {

    if (data.d == "1") {
        if (window.frameElement && window.frameElement.id === "zeoModalIfrm") {
            window.parent.RetunOTP(data.d);
        }
        else if (window.opener && !window.opener.closed) {
            window.opener.RetunOTP(data.d);
            window.close();
        }
    }
    else if (data.d == "3") {
        window.location.replace(window.location.href);
    }
    else {
        alert("입력값이 일치하지 않습니다");
    }
}
