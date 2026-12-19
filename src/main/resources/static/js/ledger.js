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

    // 부품 재고 금액 직접 입력
    $("#stockValueForm").on("submit", function (e) {
        e.preventDefault();
        saveStockValue();
    });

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

// 부품 재고 금액 저장 (값 하나를 덮어쓴다)
function saveStockValue() {

    const amount = Number($("#stockValueInput").val());

    if ($("#stockValueInput").val() === "" || !Number.isInteger(amount) || amount < 0) {
        alert("부품 재고 금액은 0원 이상의 숫자로 입력해 주세요.");
        return;
    }

    if (!confirm("부품 재고를 " + won(amount) + "원으로 저장할까요?")) {
        return;
    }

    const $btn = $("#btnStockValue").prop("disabled", true);

    $.ajax({
        url: "/api/v1/ledger/stock-value",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({ password: ledgerPassword, amount: amount }),
        dataType: "JSON"
    }).then(
        function (res) {
            render(res);
        },
        function (xhr) {
            if (handleAuthError(xhr)) return;
            alert(errorText(xhr, "저장하지 못했습니다."));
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

    renderAsset(res);
    renderMonths(res.rows);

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

// 총 자산 박스 그리기 (계산은 서버가 하고, 여기서는 더해서 보여주기만 한다)
// 총 자산 = 계좌 잔액 + 부품 재고(직접 입력한 값) + 판매중·예약중 PC 판매가
function renderAsset(res) {

    const total = res.balance + res.stockValue + res.salePcValue;

    $("#totalAsset").text(won(total) + "원").toggleClass("minus", total < 0);
    $("#assetBalance").text(won(res.balance) + "원");
    $("#assetStock").text(won(res.stockValue) + "원");
    $("#assetPc").text(won(res.salePcValue) + "원");
    $("#assetPcCount").text("(" + res.salePcCount + "대, 판매가 그대로)");

    // 입력칸에는 지금 저장된 값을 채워 둔다 (고칠 때 거기서부터 수정)
    $("#stockValueInput").val(res.stockValue);

    // 참고용: 매입 시세 × 수량
    $("#expectedStock").text(won(res.expectedStockValue) + "원");
    $("#expectedNoPrice").text(res.noPriceStockCount > 0
        ? "· 매입 시세 없는 재고 " + res.noPriceStockCount + "종 제외"
        : "");
    $("#stockValueUpd").text(res.stockValueUpdDt
        ? "· 마지막 입력 " + formatDateTime(res.stockValueUpdDt)
        : "");
}

// 월별 마감 표 그리기
//
// 서버가 준 기록(최신순)을 오래된 것부터 다시 훑으면서 잔액을 0부터 쌓는다.
//   - 들어온 돈 / 나간 돈 : 그 달 입금 합계 / 출금 합계
//   - 마감 잔액          : 그 달 마지막 기록 뒤의 잔액 (이번 달은 아직 안 끝났으니 "현재 잔액")
//   - 전월 대비          : 이번 달 마감 잔액 - 지난달 마감 잔액
//
// 기록이 없는 달도 빠지지 않게 첫 기록 달부터 이번 달까지 한 달씩 채운다.
// (기록 없는 달은 들어온 돈·나간 돈 0, 마감 잔액은 지난달 그대로, 전월 대비 0)
// 표에는 최신 달이 위로 오게 보여준다.
function renderMonths(rows) {

    const $tbody = $("#monthList").empty();

    if (rows.length === 0) {
        $tbody.append('<tr><td colspan="5" class="ledger-empty">아직 기록이 없어요.</td></tr>');
        return;
    }

    // 1) 달별 입금/출금 합계 모으기 { "2026-12": { in: 0, out: 0 } }
    const sums = {};
    rows.forEach(function (r) {
        const key = r.regDt.substring(0, 7);            // "2026-12-11T..." -> "2026-12"
        if (!sums[key]) sums[key] = { in: 0, out: 0 };
        if (r.type === "IN") sums[key].in += r.amount;
        else sums[key].out += r.amount;
    });

    // 2) 첫 기록 달 ~ 이번 달까지 한 달씩 (rows는 최신순이라 마지막 줄이 가장 오래된 기록)
    const firstKey = rows[rows.length - 1].regDt.substring(0, 7);
    const thisKey = monthKey(new Date());

    const months = [];
    let balance = 0;      // 잔액 누적 (0부터)
    let prevClose = null; // 지난달 마감 잔액 (첫 달은 비교할 달이 없음)

    for (let key = firstKey; key <= thisKey; key = nextMonthKey(key)) {
        const s = sums[key] || { in: 0, out: 0 };
        balance += s.in - s.out;

        months.push({
            key: key,
            in: s.in,
            out: s.out,
            close: balance,
            diff: (prevClose === null) ? null : balance - prevClose,
            current: key === thisKey
        });
        prevClose = balance;
    }

    // 3) 최신 달부터 그리기
    months.reverse().forEach(function (m) {
        const $tr = $("<tr>");

        $tr.append($("<td>").text(
            m.key.replace("-", "년 ") + "월" + (m.current ? " (진행 중)" : "")));
        $tr.append($('<td class="ledger-amount in">').text(m.in ? "+" + won(m.in) : "0"));
        $tr.append($('<td class="ledger-amount out">').text(m.out ? "-" + won(m.out) : "0"));
        $tr.append($('<td class="ledger-running">').text(won(m.close)));

        const $diff = $('<td class="ledger-diff">');
        if (m.diff === null) {
            $diff.text("-");                                   // 첫 달: 비교할 지난달 없음
        } else if (m.diff > 0) {
            $diff.addClass("in").text("+" + won(m.diff));
        } else if (m.diff < 0) {
            $diff.addClass("out").text("-" + won(-m.diff));
        } else {
            $diff.text("0");
        }
        $tr.append($diff);

        $tbody.append($tr);
    });
}

// Date -> "2026-12"
function monthKey(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

// "2026-12" -> "2027-01"
function nextMonthKey(key) {
    let y = Number(key.substring(0, 4));
    let m = Number(key.substring(5, 7)) + 1;
    if (m > 12) { m = 1; y++; }
    return y + "-" + String(m).padStart(2, "0");
}

// 12345 -> "12,345"
function won(n) {
    return n.toLocaleString("ko-KR");
}

function lock() {
    ledgerPassword = null;
    $("#monthList").empty();
    $("#ledgerList").empty();
    $("#balance").text("0원");
    $("#totalAsset, #assetBalance, #assetStock, #assetPc, #expectedStock").text("0원");
    $("#stockValueInput").val("");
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
