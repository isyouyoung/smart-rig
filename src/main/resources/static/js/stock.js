// 재고 관리 화면 (관리자만)
//   [현재 재고] : 지금 1개 이상 있는 부품 + 최근 입고일
//   [나간 부품] : 출고 기록 (최신순). 품절된 부품도 여기서 확인
//   부품 이름을 누르면 그 부품의 입출고 기록이 아래에 펼쳐진다

//   [출고] 버튼 : 수량·사유·받은 금액을 적고 재고에서 뺀다

// 화면에 보일 이름. 종류순 정렬도 이 순서를 쓴다
const TYPE_LABEL = {
    CPU: "CPU", BOARD: "메인보드", RAM: "램", SSD: "SSD", HDD: "HDD",
    VGA: "그래픽카드", POWER: "파워", CASE: "케이스", MONITOR: "모니터",
    KEYBOARD: "키보드", MOUSE: "마우스", SPEAKER: "스피커"
};
const TYPE_ORDER = Object.keys(TYPE_LABEL);

const OUT_PAGE_SIZE = 30;

let stockList = [];         // 현재 재고 전체 (검색·정렬은 브라우저에서)
let selectedType = "";      // 고른 종류 ("" = 전체)
let lastOutId = null;       // 나간 부품 목록 맨 아래 기록 번호
let outRequested = false;   // 나간 부품은 탭을 처음 누를 때만 불러온다
let outTarget = null;       // 지금 출고 창에 띄운 부품

$(function () {

    loadStocks();

    $(".stock-tab").on("click", function () {
        const isNow = $(this).data("tab") === "NOW";
        $(".stock-tab").removeClass("active");
        $(this).addClass("active");
        $("#nowBox").toggle(isNow);
        $("#outBox").toggle(!isNow);

        if (!isNow && !outRequested) {
            loadOutHistory();
        }
    });

    $("#typeChips").on("click", ".stock-chip", function () {
        selectedType = $(this).attr("data-type");
        $(this).addClass("active").siblings().removeClass("active");
        renderStocks();
    });

    $("#stockKeyword").on("input", renderStocks);
    $("#stockSort").on("change", renderStocks);
    $("#btnOutMore").on("click", loadOutHistory);

    // 두 표 모두: 부품 이름 클릭 -> 기록 펼치기/접기
    $(".stock-table").on("click", ".stock-name", function () {
        toggleHistory($(this));
    });

    // 출고 창
    $("#stockList").on("click", ".stock-out-btn", function () {
        openOutDialog($(this).data("item"));
    });
    $("#btnOutCancel").on("click", function () {
        $("#outDialog")[0].close();
    });
    $("#outForm").on("submit", function (e) {
        e.preventDefault();
        submitStockOut();
    });
});

// ===== 현재 재고 =====

function loadStocks() {
    $.ajax({ url: "/inventory/v1/stocks", type: "GET", dataType: "JSON" }).then(
        function (list) {
            stockList = list;
            renderTypeChips();
            renderStocks();
        },
        function (xhr) {
            if (handleAuthError(xhr)) return;
            showMessage($("#stockList").empty(), 5, "재고를 불러오지 못했습니다. (" + xhr.status + ")");
        }
    );
}

// 종류 버튼: 재고가 있는 종류만 [램 5] 처럼 부품 가짓수와 함께
function renderTypeChips() {

    const counts = {};
    stockList.forEach(function (s) {
        const type = s.itemType || "";
        counts[type] = (counts[type] || 0) + 1;
    });

    // 고른 종류의 재고가 방금 다 나갔으면 "전체"로 돌아간다
    if (!counts[selectedType]) selectedType = "";

    const $box = $("#typeChips").empty();
    $box.append(makeChip("", "전체", stockList.length));

    Object.keys(counts).filter(Boolean).sort(compareType).forEach(function (type) {
        $box.append(makeChip(type, typeLabel(type), counts[type]));
    });
}

function makeChip(type, label, count) {
    return $('<button type="button" class="stock-chip">')
        .attr("data-type", type)
        .toggleClass("active", type === selectedType)
        .text(label + " " + count);
}

function renderStocks() {

    // 띄어쓰기로 나눈 단어가 모두 들어 있는 부품만 ("ddr4 8")
    const words = $("#stockKeyword").val().toLowerCase().split(/\s+/).filter(Boolean);
    const sort = $("#stockSort").val();

    const list = stockList.filter(function (s) {
        if (selectedType && s.itemType !== selectedType) return false;
        const key = (typeLabel(s.itemType) + " " + s.modelName).toLowerCase();
        return words.every(function (w) { return key.indexOf(w) !== -1; });
    });

    list.sort(function (a, b) {
        if (sort !== "TYPE" && a.lastInDate !== b.lastInDate) {
            // 입고 기록이 없는 부품은 항상 맨 뒤
            if (!a.lastInDate) return 1;
            if (!b.lastInDate) return -1;
            const diff = a.lastInDate < b.lastInDate ? -1 : 1;   // "2026-12-05" 글자 비교 = 날짜 비교
            return sort === "OLD" ? diff : -diff;
        }
        return compareType(a.itemType, b.itemType)
            || a.modelName.localeCompare(b.modelName, "ko", { numeric: true });
    });

    const total = list.reduce(function (sum, s) { return sum + s.quantity; }, 0);
    $("#stockSummary").text("부품 " + list.length + "종 · 총 " + total + "개");

    const $tbody = $("#stockList").empty();

    if (list.length === 0) {
        showMessage($tbody, 5, stockList.length === 0 ? "지금 있는 재고가 없어요." : "조건에 맞는 재고가 없어요.");
        return;
    }

    list.forEach(function (s) {
        $tbody.append(
            $("<tr>")
                .append(typeCell(s.itemType))
                .append(nameCell(s))
                .append($('<td class="num stock-qty">').text(s.quantity + "개"))
                .append($('<td class="date">').text(s.lastInDate || "기록 없음"))
                .append($('<td class="num">').append(
                    $('<button type="button" class="stock-out-btn">출고</button>').data("item", s)))
        );
    });
}

// ===== 출고 =====

function openOutDialog(item) {
    outTarget = item;
    $("#outForm")[0].reset();
    $("#outError").text("");
    $("#outPartName").text(item.modelName);
    $("#outPartStock").text("(재고 " + item.quantity + "개)");
    $("#outQuantity").attr("max", item.quantity).val(1);
    $("#outDialog")[0].showModal();
    $("#outReason").trigger("focus");
}

function submitStockOut() {

    const item = outTarget;
    const quantity = Number($("#outQuantity").val());
    const reason = $("#outReason").val().trim();
    const amountText = $("#outAmount").val();

    // 수량·금액의 범위는 input의 min/max가 막아준다. 공백만 적은 사유는 여기서 막는다
    if (!reason) {
        $("#outError").text("사유를 입력해 주세요.");
        return;
    }

    const $btn = $("#btnOutSubmit").prop("disabled", true);   // 두 번 눌러서 두 번 빠지는 것 방지
    $("#outError").text("");

    $.ajax({
        url: "/inventory/v1/stockOut",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            modelId: item.modelId,
            quantity: quantity,
            reason: reason,
            receivedAmount: amountText === "" ? null : Number(amountText)
        }),
        dataType: "JSON"
    }).then(
        function (res) {
            $("#outDialog")[0].close();
            const amount = Number(amountText);
            $("#stockNotice").text(
                item.modelName + " " + res.quantity + "개를 출고했어요. 남은 재고 " + res.currentStock + "개"
                + (amount > 0 ? " · 계좌 입금 " + amount.toLocaleString("ko-KR") + "원" : ""));

            loadStocks();

            // 나간 부품 탭은 다음에 누를 때 처음부터 다시 불러온다
            outRequested = false;
            lastOutId = null;
        },
        function (xhr) {
            if (handleAuthError(xhr)) return;
            const res = xhr.responseJSON;
            $("#outError").text(res && res.message ? res.message : "출고하지 못했습니다. (" + xhr.status + ")");
        }
    ).always(function () {
        $btn.prop("disabled", false);
    });
}

// ===== 나간 부품 =====

function loadOutHistory() {

    outRequested = true;
    const $btn = $("#btnOutMore").prop("disabled", true);
    const params = { size: OUT_PAGE_SIZE };
    if (lastOutId !== null) params.beforeId = lastOutId;

    $.ajax({ url: "/inventory/v1/outHistory", type: "GET", data: params, dataType: "JSON" }).then(
        function (list) {
            const $tbody = $("#outList");

            if (lastOutId === null) {
                $tbody.empty();
                if (list.length === 0) {
                    showMessage($tbody, 5, "아직 나간 부품 기록이 없어요.");
                }
            }

            list.forEach(function (h) { $tbody.append(makeOutRow(h)); });

            if (list.length > 0) lastOutId = list[list.length - 1].historyId;
            $btn.toggle(list.length === OUT_PAGE_SIZE);
        },
        function (xhr) {
            if (handleAuthError(xhr)) return;
            if (lastOutId === null) {
                outRequested = false;   // 탭을 다시 누르면 다시 시도
                showMessage($("#outList").empty(), 5, "기록을 불러오지 못했습니다. (" + xhr.status + ")");
            } else {
                alert("기록을 더 불러오지 못했습니다. (" + xhr.status + ")");
            }
        }
    ).always(function () {
        $btn.prop("disabled", false);
    });
}

function makeOutRow(h) {

    const $name = nameCell(h);
    if (h.memo) $name.append($('<span class="stock-memo">').text(h.memo));
    if (h.restored) $name.append('<span class="stock-badge">재고로 돌아옴</span>');

    const soldOut = h.currentStock === 0;

    return $("<tr>")
        .append(typeCell(h.itemType))
        .append($name)
        .append($('<td class="num">').text(h.quantity + "개"))
        .append($('<td class="num">').toggleClass("stock-soldout", soldOut)
            .text(soldOut ? "품절" : h.currentStock + "개"))
        .append($('<td class="date">').text(h.date));
}

// ===== 부품 하나의 입출고 기록 펼치기 =====

function toggleHistory($btn) {

    const $row = $btn.closest("tr");

    // 이미 펼쳐져 있으면 접는다
    if ($btn.attr("aria-expanded") === "true") {
        $btn.attr("aria-expanded", "false");
        $row.next(".stock-detail").remove();
        return;
    }

    $btn.attr("aria-expanded", "true");
    const $list = $('<ul class="stock-history">').append("<li>불러오는 중...</li>");
    $row.after(
        $('<tr class="stock-detail">').append(
            $("<td>").attr("colspan", $row.children().length).append($list))
    );

    $.ajax({
        url: "/inventory/v1/modelHistory",
        type: "GET",
        data: { modelId: $btn.data("modelId") },
        dataType: "JSON"
    }).then(
        function (list) {
            $list.empty();
            if (list.length === 0) {
                $list.append("<li>입출고 기록이 없어요.</li>");
                return;
            }
            list.forEach(function (h) {
                const isIn = h.changeType === "IN";
                const $li = $("<li>")
                    .append($('<span class="stock-date">').text(h.date))
                    .append($("<span>").addClass(isIn ? "stock-in" : "stock-out").text(isIn ? "입고" : "출고"))
                    .append($("<b>").text((isIn ? "+" : "-") + h.quantity))
                    .append($('<span class="stock-memo">').text(h.memo || ""));
                if (h.restored) $li.append('<span class="stock-badge">재고로 돌아옴</span>');
                $list.append($li);
            });
        },
        function (xhr) {
            if (handleAuthError(xhr)) return;
            $list.empty().append($("<li>").text("기록을 불러오지 못했습니다. (" + xhr.status + ")"));
        }
    );
}

// ===== 공통 =====

function typeLabel(type) {
    return TYPE_LABEL[type] || type || "-";
}

// 모르는 종류는 맨 뒤로
function compareType(a, b) {
    const ia = TYPE_ORDER.indexOf(a), ib = TYPE_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
}

function typeCell(type) {
    return $("<td>").append($('<span class="stock-type">').text(typeLabel(type)));
}

// 부품 이름은 .text()로 넣는다 (이름에 < > 같은 문자가 있어도 안전)
function nameCell(item) {
    return $("<td>").append(
        $('<button type="button" class="stock-name" aria-expanded="false">')
            .data("modelId", item.modelId)
            .text(item.modelName)
    );
}

function showMessage($tbody, colspan, text) {
    $tbody.append($("<tr>").append($('<td class="stock-empty">').attr("colspan", colspan).text(text)));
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
