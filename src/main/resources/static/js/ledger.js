// 자산 관리 화면: 비밀번호 확인 -> 잔액 + 기록 / 직접 입출금
//
// 비밀번호는 이 화면이 열려 있는 동안만 변수에 들고 있다 (브라우저 저장소에는 안 넣는다).
// 새로고침하거나 [잠그기]를 누르면 사라져서 다시 입력해야 한다.
// 서버는 세션이 없어서, 요청할 때마다 비밀번호를 같이 보내 확인한다.

let ledgerPassword = null;

$(function () {

    $("#ledgerPassword").trigger("focus");

    // 열기
    $("#unlockForm").on("submit", function (e) {
        e.preventDefault();
        const pw = $("#ledgerPassword").val();
        if (!pw) {
            $("#lockMsg").text("비밀번호를 입력해 주세요.");
            return;
        }
        loadLedger(pw);
    });

    // 잠그기: 비밀번호를 잊고 처음 화면으로
    $("#btnLock").on("click", lock);

    // 직접 입금/출금
    $("#entryForm").on("submit", function (e) {
        e.preventDefault();
        addEntry();
    });
});

function loadLedger(pw) {

    const $btn = $("#btnUnlock").prop("disabled", true);
    $("#lockMsg").text("");

    $.ajax({
        url: "/api/v1/ledger/view",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({ password: pw }),
        dataType: "JSON"
    }).then(
        function (res) {
            ledgerPassword = pw;
            $("#ledgerPassword").val("");
            $("#lockBox").hide();
            $("#ledgerBox").show();
            render(res);
        },
        function (xhr) {
            if (handleAuthError(xhr)) return;
            $("#lockMsg").text(errorText(xhr, "열지 못했습니다."));
            $("#ledgerPassword").val("").trigger("focus");
        }
    ).always(function () {
        $btn.prop("disabled", false);
    });
}

function addEntry() {

    const type = $("#entryType").val();
    const amount = Number($("#entryAmount").val());
    const desc = $("#entryDesc").val().trim();

    if (!Number.isInteger(amount) || amount < 1) {
        alert("금액은 1원 이상의 숫자로 입력해 주세요.");
        return;
    }
    if (!desc) {
        alert("내용을 입력해 주세요.");
        return;
    }

    const typeText = (type === "IN") ? "입금" : "출금";
    if (!confirm("[" + typeText + "] " + amount.toLocaleString("ko-KR") + "원\n" + desc + "\n\n이대로 기록할까요?")) {
        return;
    }

    const $btn = $("#btnEntry").prop("disabled", true);

    $.ajax({
        url: "/api/v1/ledger/entries",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({ password: ledgerPassword, type: type, amount: amount, description: desc }),
        dataType: "JSON"
    }).then(
        function (res) {
            $("#entryAmount").val("");
            $("#entryDesc").val("");
            render(res);
        },
        function (xhr) {
            if (handleAuthError(xhr)) return;
            alert(errorText(xhr, "기록하지 못했습니다."));
        }
    ).always(function () {
        $btn.prop("disabled", false);
    });
}

// 잔액 + 기록 표 그리기
// 서버는 최신순으로 준다. 줄마다 "그때 잔액"을 보여주려고 맨 위(현재 잔액)부터 거꾸로 빼 내려간다.
function render(res) {

    $("#balance")
        .text(res.balance.toLocaleString("ko-KR") + "원")
        .toggleClass("minus", res.balance < 0);

    const $tbody = $("#ledgerList").empty();

    if (res.rows.length === 0) {
        $tbody.append('<tr><td colspan="5" class="ledger-empty">아직 기록이 없어요. 위에서 시작 자금을 입금해 보세요.</td></tr>');
        return;
    }

    let running = res.balance;

    res.rows.forEach(function (r) {
        const isIn = r.type === "IN";

        const $tr = $("<tr>");
        $tr.append($("<td>").text(formatDateTime(r.regDt)));
        $tr.append($("<td>").append(
            $('<span class="ledger-type">').addClass(isIn ? "in" : "out").text(isIn ? "입금" : "출금")));
        $tr.append($("<td>").text(r.description));
        $tr.append($('<td class="ledger-amount">').addClass(isIn ? "in" : "out")
            .text((isIn ? "+" : "-") + r.amount.toLocaleString("ko-KR")));
        $tr.append($('<td class="ledger-running">').text(running.toLocaleString("ko-KR")));
        $tbody.append($tr);

        // 다음(더 예전) 줄의 잔액 = 이 기록 전의 잔액
        running -= isIn ? r.amount : -r.amount;
    });
}

function lock() {
    ledgerPassword = null;
    $("#ledgerList").empty();
    $("#balance").text("0원");
    $("#ledgerBox").hide();
    $("#lockBox").show();
    $("#lockMsg").text("");
    $("#ledgerPassword").trigger("focus");
}

// 로그인 만료(401) / 권한 없음(403) 처리. 처리했으면 true
function handleAuthError(xhr) {
    if (xhr.status === 401) {
        alert("로그인이 만료되었습니다. 다시 로그인해 주세요.");
        location.href = "/html/ss/login.html";
        return true;
    }
    if (xhr.status === 403) {
        alert("관리자만 사용할 수 있습니다.");
        location.href = "/index.html";
        return true;
    }
    return false;
}

function errorText(xhr, defaultMsg) {
    if (xhr.responseJSON && xhr.responseJSON.message) {
        return xhr.responseJSON.message;
    }
    return defaultMsg + " (" + xhr.status + ")";
}

// "2026-12-11T23:31:05" -> "12/11 23:31"
function formatDateTime(text) {
    if (!text) return "";
    return text.substring(5, 10).replace("-", "/") + " " + text.substring(11, 16);
}
