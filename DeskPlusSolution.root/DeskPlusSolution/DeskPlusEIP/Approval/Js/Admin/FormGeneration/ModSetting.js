ModSetting = {}

var ZQZCArray = [];
var ZQZCRow = "";
var ZQZCRowMax = 0;

ModSetting.Revisions = {
    rows: [],
    busy: false,
    ready: false,
    // Increment strings directly so long numeric revisions do not lose precision.
    Next: function (value) {
        if (value === null) return 'A';
        value = $.trim(value);
        var numeric = /^[0-9]+$/.test(value);
        if (!numeric && !/^[A-Za-z]+$/.test(value)) return '';
        var chars = value.toUpperCase().split('');
        for (var i = chars.length - 1; i >= 0; i--) {
            if (chars[i] == (numeric ? '9' : 'Z')) chars[i] = numeric ? '0' : 'A';
            else {
                chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
                return chars.join('');
            }
        }
        return (numeric ? '1' : 'A') + chars.join('');
    },
    IsValidDate: function (value) {
        var parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (!parts || parts[1] === '0000') return false;
        var year = Number(parts[1]), month = Number(parts[2]), day = Number(parts[3]);
        var date = new Date(0);
        date.setUTCFullYear(year, month - 1, day);
        return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    },
    Init: function () {
        var self = this;
        $('.revision-history').on('keydown', 'a[role="button"]', function (e) {
            if (e.which !== 13 && e.which !== 32) return;
            e.preventDefault();
            if (this.getAttribute('aria-disabled') !== 'true') this.click();
        });
        $('#btnRevisionAdd').click(function (e) {
            e.preventDefault();
            if (this.getAttribute('aria-disabled') === 'true') return;
            if (self.busy || $('#revisionEditor').length) return;
            if (self.ready) self.Edit(null);
            else self.Load(true);
        });
        self.Load();
    },
    SetAddEnabled: function (enabled) {
        $('#btnRevisionAdd').toggleClass('disabled', !enabled)
            .attr({ 'aria-disabled': enabled ? 'false' : 'true', tabindex: enabled ? 0 : -1 });
    },
    Request: function (method, values, success, file) {
        var self = this;
        self.busy = true;
        ParamArray = values;
        CallEncrypt(CallGetParam());
        var save = method == 'SaveRevision', data = JSON.stringify({ p: GetEncryptValue });
        if (save) {
            data = new FormData();
            $.each(values, function (key, value) { data.append(key, value); });
            data.append('token', RevisionToken);
            if (file) data.append('file', file);
        }
        return $.ajax({
            type: 'POST', url: save ? '/DeskPlusEIP/Approval/Admin/FormGeneration/RevisionFile.ashx'
                : '/DeskPlusEIP/Approval/Ws/Admin/FormGeneration/ModSetting.asmx/' + method,
            contentType: save ? false : 'application/json; charset=utf-8', dataType: 'json',
            processData: false, data: data,
            timeout: save ? 0 : 15000,
            success: function (data) { self.busy = false; success(save ? data : data.d); },
            error: function (xhr) {
                self.busy = false;
                var message = RevisionText.requestFailed;
                try { message = JSON.parse(xhr.responseText).message || message; } catch (ignore) { }
                $('#revisionStatus').text(message);
            }
        });
    },
    Load: function (addAfterLoad) {
        var self = this, status = $('#revisionStatus');
        self.ready = false;
        self.SetAddEnabled(false);
        $('#revisionEmpty').hide();
        status.text(RevisionText.loading);
        self.Request('GetRevisions', { formID: FormID }, function (rows) {
            if (!$.isArray(rows)) {
                status.text(RevisionText.requestFailed);
                self.SetAddEnabled(true);
                return;
            }
            self.rows = rows;
            self.ready = true;
            status.text('');
            self.Render();
            if (addAfterLoad) self.Edit(null);
        }).fail(function () {
            self.SetAddEnabled(true);
        });
    },
    Button: function (label, action) {
        return $('<a class="btn" role="button" tabindex="0"></a>').text(label).click(function (e) {
            e.preventDefault();
            action();
        });
    },
    CanChangeRow: function () {
        if ($('#revisionEditor').length) {
            alert(RevisionText.finishEditing);
            return false;
        }
        return !this.busy;
    },
    ScrollToBottom: function (row) {
        var page = document.scrollingElement || document.documentElement;
        for (var container = row.parentElement; container; container = container.parentElement) {
            if (container === page || (container.scrollHeight > container.clientHeight &&
                /^(auto|scroll|overlay)$/.test(window.getComputedStyle(container).overflowY))) {
                container.scrollTop = container.scrollHeight;
            }
        }
    },
    Attachment: function (item) {
        var cell = $('<span></span>');
        if (!item || !item.fileName) return cell.text('-');
        var name = $('<span></span>');
        if (item.id) {
            name = $('<button type="button" class="revision-file-download"></button>').click(function () {
                window.location.href = '/DeskPlusEIP/Approval/Admin/FormGeneration/RevisionFile.ashx?formID=' +
                    encodeURIComponent(FormID) + '&id=' + encodeURIComponent(item.id);
            });
        }
        name.text(item.fileName).appendTo(cell);
        $('<span class="app_subtxt"></span>').text(' (' + (item.fileSize / 1024).toFixed(1) + ' KB)').appendTo(cell);
        return cell;
    },
    Render: function () {
        var self = this, body = $('#revisionRows').empty();
        $('#revisionCount').text(RevisionText.count.replace('{0}', self.rows.length));
        self.SetAddEnabled(true);
        $('#revisionEmpty').toggle(self.rows.length === 0);
        $.each(self.rows, function (_, item) {
            var row = $('<tr></tr>').appendTo(body);
            $('<td class="center"></td>').text(item.revNo).appendTo(row);
            $('<td class="center"></td>').text(item.date).appendTo(row);
            $('<td class="revision-wrap revision-description"></td>').text(item.contents).appendTo(row);
            $('<td class="center revision-wrap"></td>').append(self.Attachment(item)).appendTo(row);
            $('<td class="center"></td>').text(item.creator).appendTo(row);
            var actions = $('<div class="revision-actions"></div>').appendTo($('<td></td>').appendTo(row));
            self.Button(RevisionText.edit, function () {
                if (self.CanChangeRow()) self.Edit(item, row);
            }).appendTo(actions);
            self.Button(RevisionText.remove, function () {
                if (self.CanChangeRow() && confirm(RevisionText.confirmDelete)) {
                    self.Request('SaveRevision', { formID: FormID, id: item.id, 'delete': '1' }, function () { self.Load(); });
                }
            }).addClass('btn-danger').appendTo(actions);
        });
    },
    Edit: function (item, original) {
        var self = this, now = new Date();
        function pad(n) { return n < 10 ? '0' + n : String(n); }
        function showFieldError(field, message) {
            alert(message);
            field.focus();
        }
        var row = $('<tr id="revisionEditor"></tr>');
        self.SetAddEnabled(false);
        $('#revisionEmpty').hide();
        if (original) original.hide().after(row); else row.appendTo('#revisionRows');
        var rev = $('<input type="text" maxlength="50" aria-label="Rev No" class="revision-input revision-number" />')
            .val(item ? item.revNo : self.Next(self.rows.length ? self.rows[self.rows.length - 1].revNo : null));
        var date = $('<input type="text" maxlength="10" class="revision-input" />')
            .attr('aria-label', RevisionText.date)
            .val(item ? item.date : now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()));
        var contents = $('<input type="text" maxlength="2000" class="revision-input" />')
            .attr({ 'aria-label': RevisionText.contents, placeholder: RevisionText.contentsPlaceholder })
            .val(item ? item.contents : '');
        $('<td class="center"></td>').append(rev).appendTo(row);
        var dateField = $('<div class="revision-date"></div>').append(date).appendTo($('<td></td>').appendTo(row));
        $('<td></td>').append(contents).appendTo(row);
        var fileCell = $('<td class="revision-wrap"></td>').appendTo(row);
        var storedFile = item && item.fileName ? item : null;
        var removeStoredFile = false;
        var fileInput = $('<input type="file" accept=".pdf,.png,.jpg,.jpeg" />')
            .attr('aria-label', RevisionText.attachment).hide().appendTo(fileCell);
        var fileChooser = $('<div class="revision-file-chooser"></div>').appendTo(fileCell);
        var chooseFile = self.Button(RevisionText.chooseFile, function () {
            if (!self.busy) fileInput[0].click();
        }).appendTo(fileChooser);
        var fileHint = $('<span id="revisionFileHint" class="revision-file-hint"></span>')
            .text(RevisionText.attachmentHint).appendTo(fileChooser);
        var fileName = $('<span class="revision-file-name" aria-live="polite"></span>').appendTo(fileChooser);
        var removeFile = $('<button type="button" class="revision-file-remove">×</button>')
            .attr({ 'aria-label': RevisionText.removeAttachment, title: RevisionText.removeAttachment })
            .click(function () {
                if (self.busy) return;
                fileInput.val('');
                removeStoredFile = !!storedFile;
                updateFilePreview();
                chooseFile.focus();
            }).appendTo(fileChooser);

        function updateFilePreview() {
            var selected = fileInput[0].files[0];
            var attachment = removeStoredFile ? null : storedFile;
            if (selected) {
                attachment = { fileName: selected.name, fileSize: selected.size };
            }
            chooseFile.text(attachment ? RevisionText.changeFile : RevisionText.chooseFile);
            if (attachment) chooseFile.removeAttr('aria-describedby');
            else chooseFile.attr('aria-describedby', 'revisionFileHint');
            fileHint.toggle(!attachment);
            fileName.empty().toggle(!!attachment);
            if (attachment) fileName.append(self.Attachment(attachment));
            removeFile.toggle(!!attachment);
        }

        fileInput.change(function () {
            if (this.files.length) removeStoredFile = false;
            updateFilePreview();
        });
        updateFilePreview();
        $('<td class="center"></td>').text(item ? item.creator : RevisionUserName).appendTo(row);
        var actions = $('<div class="revision-actions"></div>').appendTo($('<td></td>').appendTo(row));
        self.Button(RevisionText.save, function () {
            if (self.busy) return;
            var revNo = $.trim(rev.val()), revisionDate = $.trim(date.val()), details = $.trim(contents.val());
            if (!revNo) return showFieldError(rev, RevisionText.numberRequired);
            if (revNo.length > rev[0].maxLength) return showFieldError(rev, RevisionText.numberLength);
            if (!revisionDate) return showFieldError(date, RevisionText.dateRequired);
            if (!self.IsValidDate(revisionDate)) return showFieldError(date, RevisionText.dateInvalid);
            if (!details) return showFieldError(contents, RevisionText.contentsRequired);
            if (details.length > contents[0].maxLength) return showFieldError(contents, RevisionText.contentsLength);
            var file = fileInput[0].files[0];
            if (file && (!/\.(pdf|png|jpe?g)$/i.test(file.name) || !file.size || file.size > 20 * 1024 * 1024)) {
                alert(RevisionText.attachmentConstraint); return;
            }
            self.Request('SaveRevision', { formID: FormID, id: item ? item.id : 0,
                revNo: revNo, date: revisionDate, contents: details, 'delete': '0',
                removeFile: removeStoredFile ? '1' : '0' }, function () {
                    date.datepick('hide', 0).datepick('destroy');
                    row.remove();
                    self.Load();
                }, file);
        }).addClass('btn-secondary').appendTo(actions);
        self.Button(RevisionText.cancel, function () {
            if (self.busy) return;
            date.datepick('hide', 0).datepick('destroy');
            self.Render();
        }).appendTo(actions);
        date.datepick($.extend({}, $.datepicker.regional[PreLangReal] || $.datepicker.regional[PreLang], {
            dateFormat: 'yy-mm-dd', showOn: 'both', duration: 0, buttonText: RevisionText.calendar,
            buttonImage: ImagePath + '/Icon/calendar.gif'
        }));
        dateField.find('.datepick-trigger').addClass('btn')
            .attr({ 'aria-label': RevisionText.calendar, title: RevisionText.calendar });
        (item ? rev : contents).focus();
        if (!item) {
            window.requestAnimationFrame(function () {
                if ($.contains(document, row[0])) self.ScrollToBottom(row[0]);
            });
        }
    }
};

$(function () {
    ModSetting.Revisions.Init();
});

$(function () {
    $(document).ready(function () {

        //event
        $("#ddlType").change(function (e) { e.preventDefault(); ModSetting.SelFolderType('2'); });
        $("#ctbFormName").keyup(function (e) { ModSetting.SetMultiLang(); });

        // [결재라인순서]
        $('#cbtnSeqOrder').click(function (e) { e.preventDefault(); ModSetting.SeqOrder(); });
        // [결재라인지정]
        $('#cbtnSeqLine').click(function (e) { e.preventDefault(); ModSetting.SeqLine(); });
        // [취소]
        $('#cbtnCancel').click(function (e) { e.preventDefault(); ModSetting.Cancel(); });
        // [확인]
        $('#cbtnConfirm').click(function (e) { e.preventDefault(); ModSetting.Confirm(); });

        // [폴더선택]
        $('#btnFolder').click(function (e) { e.preventDefault(); ModSetting.Folder(); });
        // [중복체크]
        $('#btnOverlap').click(function (e) { e.preventDefault(); ModSetting.Overlap(); });

        //수신추가
        $('#cbtnAddReceive').click(function (e) {
            e.preventDefault();
            ModSetting.AddRow('ZQ', 'Yes');
        });

        //참조추가
        $('#cbtnAddCarboncopy').click(function (e) {
            e.preventDefault();
            ModSetting.AddRow('ZC', 'Yes');
        });

        //수신참조정렬순서
        $('#ModSeq').click(function (e) {
            e.preventDefault();
            ModSetting.ModSeq();
        });

        //수신체크
        if (ZQCount < 1) {
            $("#cbtnAddReceive").css("display", "none");
        }

        //참조체크
        if (ZCCount < 1) {
            $("#cbtnAddCarboncopy").css("display", "none");
        }

        //수신참조설정 순서
        if (ZCCount < 1 && ZQCount < 1) {
            $("#ModSeq").css("display", "none");
        }

        ModSetting.ListRow();

        ModSetting.SelFolderType('1');
    });
});
/**************************************************
작성자   : 
작성일자 : 
작성목적 : 양식명입력 시, 다국어처리
***************************************************/
ModSetting.SetMultiLang = function () {
    var objid = "ctbFormName" + PreLang.replace("-", "").toUpperCase();
    $("#" + objid).val($("#ctbFormName").val());
}

/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : 폴더구분 선택
***************************************************/
ModSetting.SelFolderType = function (_s) {
    var folderType = $("#ddlType").val();
    if (!folderType) {
        $(".trFolderInfo").hide();
        return;
    }

    $("#ddlType option[value='']").prop("disabled", true);
    if (parseInt(folderType) > 2) {
        $(".trFolderInfo").hide();
        $("#tbFolderID").val(folderType);
        $("#ctbFolderName").val("");
    } else {
        $(".trFolderInfo").show();
        if (_s == "2") {
            $("#tbFolderID").val("");
            $("#ctbFolderName").val("");
        }
    }
}

/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : [결재라인순서]
***************************************************/
ModSetting.SeqOrder = function () {
    ParamArray = { 'formID': FormID };
    CallEncrypt(CallGetParam());
    var url = "ModSequence.aspx?p=" + GetEncryptValue;
    PopupWin("400", "400", url, "", "", true);
}

/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : [결재라인지정]
***************************************************/
ModSetting.SeqLine = function () {
    alert("결재망관리는 우선 추후에 하자"); return;
}

/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : [취소]
***************************************************/
ModSetting.Cancel = function () {
    ParamArray = {
        'currentPage': CurrentPage
        , 'recordPerPage': RecordPerPage
        , 'searchField': SearchField
        , 'searchValue': SearchValue
        , 'searchTerm': SearchTerm
        , 'searchTermValue': SearchTermValue
        , 'order': Order
        , 'formID': FormID
    };
    CallEncrypt(CallGetParam());
    location.href = "List.aspx?p=" + GetEncryptValue;
}
/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : [폴더선택]
***************************************************/
ModSetting.Folder = function () {
    //if (FolderID == 0) { alert(R_Msg_ErrSelFolder); return; }
    var folderID = $("#tbFolderID").val();
    var typeInfo = $("#ddlType").val();

    ParamArray = { 'folderID': folderID, 'typeInfo': typeInfo };
    CallEncrypt(CallGetParam());
    var url = "GetFolder.aspx?p=" + GetEncryptValue;
    PopupWin("300", "340", url, "", "", true);
}
/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : [중복체크]
***************************************************/
ModSetting.Overlap = function () {

    var nm = $("#ctbNickName").val();
    if (nm == "") { alert(R_Msg_InputNickName); $("#ctbNickName").focus(); return; }

    ParamArray = { 'nickName': nm };
    CallEncrypt(CallGetParam());

    var data = "{p:'" + GetEncryptValue + "'}";
    var obj = eval("ModSetting.OverlapScs");
    var url = "/DeskPlusEIP/Approval/Ws/Admin/FormGeneration/ModSetting.asmx/GetNickName";
    AjaxService(url, data, obj);
}
/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : 
***************************************************/
ModSetting.OverlapScs = function (data, status) {
    if (data.d > 0) {
        alert(R_Msg_ErrorOverlap);
        $("#ctbNickName").val(); $("#ctbNickName").focus();
        return;
    }
    else {
        alert(R_Msg_SuccessOverlap);
    }
}
/**************************************************
작성자   : withsuki
작성일자 : 2012.05
작성목적 : [확인]
***************************************************/
ModSetting.Confirm = function () {
    //필수입력

    var validator = new Validator($("#form1"));

    validator.checkRequired("ctbFormName", R_Msg_ErrInputName, true);

    //특수문자(^) 체크
    if (!ModSetting.CheckChar()) { alert(R_MSG_SPECIALCHAR); return; }

    if ($("#ddlType").val() == "1") {
        validator.checkRequired("ctbFolderName", R_NeedFolderInfo2, true);
    }
    if (!validator.validate()) return;

    //수신참조체크
    var AppointerKind = "";
    var DeptID = "";
    var UserID = "";
    var IsDept = "";
    var IsActive = "";

    for (var i = 0; i < ZQZCArray.length; i++) {

        var chkCount = 0;

        for (var j = 0; j < ZQZCArray.length; j++) {
            if ($("#txtDeptID" + ZQZCArray[i].id).val() == $("#txtDeptID" + ZQZCArray[j].id).val() && $("#txtUserID" + ZQZCArray[i].id).val() == $("#txtUserID" + ZQZCArray[j].id).val() && $("#txtAppointerKind" + ZQZCArray[i].id).val() == $("#txtAppointerKind" + ZQZCArray[j].id).val() && i != j) {
                chkCount = chkCount + 1;
            }
        }

        if ($("#txtAppointerKind" + ZQZCArray[i].id).val() != "ZC") {
            for (var k = 0; k < ZQZCArray.length; k++) {
                if ($("#txtAppointerKind" + ZQZCArray[k].id).val() != "ZC") {
                    if ($("#txtDeptID" + ZQZCArray[i].id).val() == $("#txtDeptID" + ZQZCArray[k].id).val() && $("#txtAppointerKind" + ZQZCArray[i].id).val() == $("#txtAppointerKind" + ZQZCArray[k].id).val()) {
                        chkCount = chkCount + 1;
                    }
                }
            }
        }

        if (chkCount > 1) {
            alert(R_Msg_ErrorUserBefore);
            return;
        }

        //수신참조 사용자ID
        if ($("#txtUserID" + ZQZCArray[i].id).val() == "") {
            alert(R_MSG_ReceiveCarboncopy);
            return;
        }

        if (i == 0) {
            AppointerKind += $("#txtAppointerKind" + ZQZCArray[i].id).val();
            DeptID += $("#txtDeptID" + ZQZCArray[i].id).val();
            UserID += $("#txtUserID" + ZQZCArray[i].id).val();
            IsDept += $("#txtIsDept" + ZQZCArray[i].id).val();
            //IsActive += $("#IsActive" + ZQZCArray[i].id).val();
            IsActive = $("input:radio[name=IsActive" + ZQZCArray[i].id + "]:checked").val();
        }
        else {
            AppointerKind += "," + $("#txtAppointerKind" + ZQZCArray[i].id).val();
            DeptID += "," + $("#txtDeptID" + ZQZCArray[i].id).val();
            UserID += "," + $("#txtUserID" + ZQZCArray[i].id).val();
            IsDept += "," + $("#txtIsDept" + ZQZCArray[i].id).val();
            //IsActive += "," + $("#IsActive" + ZQZCArray[i].id).val();
            IsActive += "," + $("input:radio[name=IsActive" + ZQZCArray[i].id + "]:checked").val();
        }
    }

    if (DeptID != "undefined") {
        $("#tbAppointerKind").val(AppointerKind);
        $("#tbDeptID").val(DeptID);
        $("#tbUserID").val(UserID);
        $("#tbIsDept").val(IsDept);
        $("#tbIsActive").val(IsActive);
    }
    else {
        $("#tbAppointerKind").val("");
        $("#tbDeptID").val("");
        $("#tbUserID").val("");
        $("#tbIsDept").val("");
        $("#tbIsActive").val("");
    }

    __doPostBack('lbtnSubmit', "MOD");
}

// 특수문자 체크
ModSetting.CheckChar = function () {
    var rtnval = true;
    var chkObj = $("#ctbFormName, #ctbNameCode, #ctbFormNameKO, #ctbFormNameEN, #ctbFormNameJA, #ctbFormNameFR, #ctbFormNameZHCN, #ctbFormNameZHTW");
    $.each(chkObj, function (i, o) {
        if ($("#" + o.id).val().indexOf("^") > -1) {
            $("#" + o.id).focus(); rtnval = false;
        }
    });
    return rtnval;
}



/**************************************************
작성자   : seo
작성일자 : 
작성목적 : EDM 권한 폴더를 띄운다
***************************************************/
ModSetting.PopEDMAuthFolder = function (_encParams) {
    var targetURL = "/DeskPlusEDM/Authentication/LoginOutSide.aspx?p=" + _encParams;

    if ($.browser.msie) {  //크롬에서 window.showModalDialog 지원하지 않는 문제 
        var rtnVal = window.showModalDialog(targetURL, "", "dialogWidth:300px; dialogHeight:366px; center: Yes; help: No; resizable: No; status: No; scroll:No");

        ConfirmGetEDMFunc(rtnVal);
    } else {
        PopupWin(305, 370, url, "", "", true);
    }
}

function ConfirmGetEDMFunc(rtnVal) {
    //PopupWin(300, 366, url, "", "", true);
    //캐비넷값이 변경되었다면!!
    if (rtnVal != "" && rtnVal != undefined) {
        $("#ctbIsLinkedEtc").val(rtnVal.split('^')[0]);
    }
}


/**********************************************************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 초기화
**********************************************************************************************/
ModSetting.ListRow = function () {

    var AppointerKind = $("#tbAppointerKind").val();
    var DeptID = $("#tbDeptID").val();
    var UserID = $("#tbUserID").val();
    var DeptName = $("#tbDeptName").val();
    var UserName = $("#tbUserName").val();
    var IsDept = $("#tbIsDept").val();
    var IsActive = $("#tbIsActive").val();

    var arrAppointerKind = AppointerKind.split(",");
    var arrDeptID = DeptID.split(",");
    var arrUserID = UserID.split(",");
    var arrDeptName = DeptName.split(",");
    var arrUserName = UserName.split(",");
    var arrIsDept = IsDept.split(",");
    var arrIsActive = IsActive.split(",");

    if (DeptID != "") {
        if (arrDeptID.length > 0) {
            var j = 1;
            for (var i = 0; i < arrDeptID.length; i++) {

                ModSetting.AddRow(arrAppointerKind[i], 'No');

                $("#txtAppointerKind" + j).val(arrAppointerKind[i]);
                $("#txtDeptID" + j).val(arrDeptID[i]);
                $("#txtUserID" + j).val(arrUserID[i]);
                $("#txtDeptName" + j).val(arrDeptName[i]);
                $("#txtUserName" + j).val(arrUserName[i]);
                $("#txtIsDept" + j).val(arrIsDept[i]);
                $("input:radio[name=IsActive" + ZQZCArray[i].id + "][value='" + arrIsActive[i] + "']").attr("checked", true);

                j = j + 1;
            }
        }
    }
    else {
        $("#dataTable").append(
		"<tr id='Add0'>"
			+ "<td colspan='4' class='center'>"
			+ R_NoContent
			+ "</td>"
		+ "</tr>")

        ModSetting.AddArray(0);
    };
}

/**************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 추가하기
***************************************************/
ModSetting.AddRow = function (_appointerKind, _GetUser) {

    var appointerKind = "";
    var fontcolror = "<font>";

    ModSetting.DelRow(0);

    ZQZCRowMax = ZQZCRowMax + 1;

    if (_appointerKind == "ZQ") {
        appointerKind = R_Receive;

        if (ZPCount > 0) {
            fontcolror = "<font color ='blue'>";
        }
        else {
            fontcolror = "<font color ='red'>";
        }
    }
    else if (_appointerKind == "ZP") {
        appointerKind = R_Receive;
        fontcolror = "<font color ='blue'>";
    }
    else {
        appointerKind = R_Carboncopy;
    }

    $("#dataTable").append(
		"<tr id='Add" + ZQZCRowMax + "'>"
            + "<td class='center'><b>" + fontcolror + appointerKind + "</font></b></td>"
            + "<td class='center'><input type='radio' name='IsActive" + ZQZCRowMax + "' id='IsActiveY" + ZQZCRowMax + "' checked value='1'/>" + R_IsActiveTitY + "&nbsp;&nbsp;&nbsp;<input type='radio' name='IsActive" + ZQZCRowMax + "' id='IsActiveN" + ZQZCRowMax + "' value='0'/>" + R_IsActiveTitN + "</td>"
            + "<td class='center'><input type='text' id='txtDeptName" + ZQZCRowMax + "' style='width: 100px !important;' disabled=true/> <input type='text' id='txtUserName" + ZQZCRowMax + "' style='width: 100px !important;' disabled=true/>"
            + "<input type='text' id='txtAppointerKind" + ZQZCRowMax + "' style='display: none' /> <input type='text' id='txtDeptID" + ZQZCRowMax + "' style='display: none' /> <input type='text' id='txtUserID" + ZQZCRowMax + "' style='display: none' /> <input type='text' id='txtIsDept" + ZQZCRowMax + "' style='display: none' />"
            + " <a href=\"javascript:ModSetting.GetUser('" + ZQZCRowMax + "','" + _appointerKind + "')\" id='cbtn" + ZQZCRowMax + "'><img src='" + ImagePath + "/Icon/icon_search.gif' /></a>"
            + "</td>"
			+ "<td class='center'><a onclick=ModSetting.DelRow(" + ZQZCRowMax + ") style='display:inline-block;' class='btn'>" + R_Btn_Del + "</a></td>"
		+ "</tr>"
	);

    ModSetting.AddArray(ZQZCRowMax)

    if (_GetUser != "No") {
        ModSetting.GetUser(ZQZCRowMax, _appointerKind)
    }
}

/**************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 삭제하기
***************************************************/
ModSetting.DelRow = function (keyID) {

    var row = $("#Add" + keyID);

    for (var i = 0; i < ZQZCArray.length; i++) {

        if (ZQZCArray[i].id == keyID) {
            ZQZCArray.splice(i, 1);
            row.remove();
            break;
        }
    }

    if ((ZQZCArray.length == 0) && (keyID != 0)) {
        ModSetting.Update();
        ModSetting.ListRow();
    }
}

/**************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 배열값 저장
***************************************************/
ModSetting.AddArray = function (keyID) {
    ZQZCArray.push({
        'id': keyID
    });
}

/**********************************************************************************************
작성자   : 이지원
작성일자 : 2016-03-18
작성목적 : 수신자 선택
**********************************************************************************************/
ModSetting.GetUser = function (p_rowID, p_appointerKind) {

    ZQZCRow = p_rowID;

    var gubun = "1";
    var callback = "GetUserReceivePath";

    if (p_appointerKind == "ZQ") {
        gubun = "1";
        callback = "GetUserReceivePath";
    }
    else {
        gubun = "3";
        callback = "GetUserCarboncopyPath";
    }

    ParamArray = {
        'gubun': gubun,
        'isCheckBox': "0",
        'callback': callback
    };

    CallEncrypt(CallGetParam());

    var url = "/DeskPlusEIP/Approval/Common/Popup/GetDeptUserSelect.aspx?p=" + GetEncryptValue;
    PopupWin(400, 507, url, "-500", "", true);

}

/**********************************************************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 수신자 추가
**********************************************************************************************/
function GetUserReceivePath(response) {

    var rtnVal = response;

    if (rtnVal != "undefined" && unescape(rtnVal) != "" && rtnVal != null) {

        rtnVal = unescape(rtnVal);

        var responseStr = rtnVal.split("");
        var items = responseStr[4].split("|");
        var itemscom = items[12].split("$");
        var itemsName = items[2].split("/");

        $("#txtDeptID" + ZQZCRow).val(itemscom[0]);
        $("#txtUserID" + ZQZCRow).val(items[1]);
        $("#txtDeptName" + ZQZCRow).val(items[11]);
        $("#txtIsDept" + ZQZCRow).val(items[0]);
        $("#txtAppointerKind" + ZQZCRow).val("ZQ");

        if (items[0] != "G") {
            if (itemsName.length > 1) {
                $("#txtUserName" + ZQZCRow).val(itemsName[0]);
            }
            else {
                $("#txtUserName" + ZQZCRow).val(items[2]);
            }
        }
        else {
            $("#txtUserID" + ZQZCRow).val("0");
        }
    }

    //중복체크
    var chkCount = 0;

    for (var j = 0; j < ZQZCArray.length; j++) {
        if ($("#txtAppointerKind" + ZQZCArray[j].id).val() != "ZC")
        {        
            if ($("#txtDeptID" + ZQZCRow).val() == $("#txtDeptID" + ZQZCArray[j].id).val()) {
                chkCount = chkCount + 1;
            }
        }
    }

    if (chkCount > 1) {
        $("#txtDeptID" + ZQZCRow).val("");
        $("#txtUserID" + ZQZCRow).val("");
        $("#txtDeptName" + ZQZCRow).val("");
        $("#txtUserName" + ZQZCRow).val("");
        $("#txtIsDept" + ZQZCRow).val("");
        $("#txtAppointerKind" + ZQZCRow).val("ZQ");
        alert(R_Msg_ErrorUserBefore);
    }
}

/**********************************************************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 참조자 추가
**********************************************************************************************/
function GetUserCarboncopyPath(response) {

    var rtnVal = response;

    if (rtnVal != "undefined" && unescape(rtnVal) != "" && rtnVal != null) {

        rtnVal = unescape(rtnVal);
        
        var responseStr = rtnVal.split("");
        var items = responseStr[4].split("|");
        var itemscom = items[12].split("$");
        var itemsName = items[2].split("/");

        $("#txtDeptID" + ZQZCRow).val(itemscom[0]);
        $("#txtUserID" + ZQZCRow).val(items[1]);
        $("#txtDeptName" + ZQZCRow).val(items[11]);
        $("#txtIsDept" + ZQZCRow).val(items[0]);
        $("#txtAppointerKind" + ZQZCRow).val("ZC");

        if (items[0] != "G") {
            if (itemsName.length > 1) {
                $("#txtUserName" + ZQZCRow).val(itemsName[0]);
            }
            else {
                $("#txtUserName" + ZQZCRow).val(items[2]);
            }
        }
        else {
            $("#txtUserID" + ZQZCRow).val("0");
        }
    }

    //중복체크
    var chkCount = 0;

    for (var j = 0; j < ZQZCArray.length; j++) {
        if ($("#txtDeptID" + ZQZCRow).val() == $("#txtDeptID" + ZQZCArray[j].id).val() && $("#txtUserID" + ZQZCRow).val() == $("#txtUserID" + ZQZCArray[j].id).val() && $("#txtAppointerKind" + ZQZCRow).val() == $("#txtAppointerKind" + ZQZCArray[j].id).val()) {
            chkCount = chkCount + 1;
        }
    }

    if (chkCount > 1) {
        $("#txtDeptID" + ZQZCRow).val("");
        $("#txtUserID" + ZQZCRow).val("");
        $("#txtDeptName" + ZQZCRow).val("");
        $("#txtUserName" + ZQZCRow).val("");
        $("#txtIsDept" + ZQZCRow).val("");
        $("#txtAppointerKind" + ZQZCRow).val("ZQ");
        alert(R_Msg_ErrorUserBefore);
    }
}

/**********************************************************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 수신결재순서변경
**********************************************************************************************/
ModSetting.ModSeq = function () {

    ModSetting.Update();

    var AppointerKind = "";
    var DeptID = "";
    var DeptName = "";
    var UserID = "";
    var UserName = "";
    var IsDept = "";
    var IsActive = "";

    for (var i = 0; i < ZQZCArray.length; i++) {
        //수신참조 사용자ID
        if (ZQZCArray[i].id != "0") {
            if ($("#txtUserID" + ZQZCArray[i].id).val() == "") {
                alert(R_MSG_ReceiveCarboncopy);
                return;
            }

            if (i == 0) {
                AppointerKind += $("#txtAppointerKind" + ZQZCArray[i].id).val();
                DeptID += $("#txtDeptID" + ZQZCArray[i].id).val();
                DeptName += $("#txtDeptName" + ZQZCArray[i].id).val();
                UserID += $("#txtUserID" + ZQZCArray[i].id).val();
                UserName += $("#txtUserName" + ZQZCArray[i].id).val();
                IsDept += $("#txtIsDept" + ZQZCArray[i].id).val();
                IsActive = $("input:radio[name=IsActive" + ZQZCArray[i].id + "]:checked").val();
            }
            else {
                AppointerKind += "," + $("#txtAppointerKind" + ZQZCArray[i].id).val();
                DeptID += "," + $("#txtDeptID" + ZQZCArray[i].id).val();
                DeptName += "," + $("#txtDeptName" + ZQZCArray[i].id).val();
                UserID += "," + $("#txtUserID" + ZQZCArray[i].id).val();
                UserName += "," + $("#txtUserName" + ZQZCArray[i].id).val();
                IsDept += "," + $("#txtIsDept" + ZQZCArray[i].id).val();
                IsActive += "," + $("input:radio[name=IsActive" + ZQZCArray[i].id + "]:checked").val();
            }
        }
    }

    ParamArray = {
        'companyID': CompanyID,
        'formID': FormID,
        'appointerKind': AppointerKind,
        'deptID': DeptID,
        'deptName': DeptName,
        'userID': UserID,
        'userName': UserName,
        'isDept': IsDept,
        'isActive': IsActive
    };
    CallEncrypt(CallGetParam());

    var url = "ModUserSequence.aspx?p=" + GetEncryptValue;
    PopupWin(400, 400, url, "-500", "", true);
}


/**********************************************************************************************
작성자   : 이지원
작성일자 : 2016-03-31
작성목적 : 결재자 업데이트
**********************************************************************************************/
ModSetting.Update = function () {
    //체크    
    var AppointerKind = "";
    var DeptID = "";
    var UserID = "";
    var IsDept = "";
    var IsActive = "";

    for (var i = 0; i < ZQZCArray.length; i++) {

        if (i == 0) {
            AppointerKind += $("#txtAppointerKind" + ZQZCArray[i].id).val();
            DeptID += $("#txtDeptID" + ZQZCArray[i].id).val();
            UserID += $("#txtUserID" + ZQZCArray[i].id).val();
            IsDept += $("#txtIsDept" + ZQZCArray[i].id).val();
            IsActive = $("input:radio[name=IsActive" + ZQZCArray[i].id + "]:checked").val();
        }
        else {
            AppointerKind += "," + $("#txtAppointerKind" + ZQZCArray[i].id).val();
            DeptID += "," + $("#txtDeptID" + ZQZCArray[i].id).val();
            UserID += "," + $("#txtUserID" + ZQZCArray[i].id).val();
            IsDept += "," + $("#txtIsDept" + ZQZCArray[i].id).val();
            IsActive += "," + $("input:radio[name=IsActive" + ZQZCArray[i].id + "]:checked").val();
        }
    }

    if (DeptID != "undefined") {
        $("#tbAppointerKind").val(AppointerKind);
        $("#tbDeptID").val(DeptID);
        $("#tbUserID").val(UserID);
        $("#tbIsDept").val(IsDept);
        $("#tbIsActive").val(IsActive);
    }
    else {
        $("#tbAppointerKind").val("");
        $("#tbDeptID").val("");
        $("#tbUserID").val("");
        $("#tbIsDept").val("");
        $("#tbIsActive").val("");
    }
}

ModSetting.LoadData = function (_appointerKind, _deptID, _deptName, _userID, _userName, _isDept, _isActive) {

    $("#tbAppointerKind").val(_appointerKind);
    $("#tbDeptID").val(_deptID);
    $("#tbDeptName").val(_deptName);
    $("#tbUserID").val(_userID);
    $("#tbUserName").val(_userName);
    $("#tbIsDept").val(_isDept);
    $("#tbIsActive").val(_isActive);

    for (var i = ZQZCArray.length; i > 0; i--) {
        ZQZCArray.splice(i, 1);
        var row = $("#Add" + i);
        row.remove();        
    }

    ZQZCArray.splice(0, 1);
    ZQZCRowMax = 0;

    ModSetting.ListRow();
}
