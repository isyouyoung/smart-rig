let modelList = [];     // 부품 목록
const priceMap = {};    // modelId -> { price: 매입 시세, sellPrice: 판매 시세 }

// 부품 종류 코드 -> 화면에 보일 이름 (MODEL.item_type 값과 같아야 한다)
const TYPE_LABEL = {
    CPU: "CPU",
    BOARD: "메인보드",
    RAM: "램",
    POWER: "파워",
    CASE: "케이스",
    SSD: "SSD",
    HDD: "HDD",
    VGA: "그래픽카드",
    KEYBOARD: "키보드",
    MOUSE: "마우스",
    SPEAKER: "스피커",
    MONITOR: "모니터"
};

$(function () {
    loadAll();

    $("#filterType").on("change", renderPriceList);
    $("#filterKeyword").on("input", renderPriceList);
    // "입력한 것만" / "입력 안 한 것만"은 반대 조건이라 둘 다 켜면 항상 0개
    // -> 하나를 켜면 다른 하나는 자동으로 끈다
    $("#filterPriced").on("change", function () {
        if (this.checked) $("#filterUnpriced").prop("checked", false);
        renderPriceList();
    });
    $("#filterUnpriced").on("change", function () {
        if (this.checked) $("#filterPriced").prop("checked", false);
        renderPriceList();
    });

    // 저장 버튼 (표가 다시 그려져도 동작하도록 위임)
    $("#priceList").on("click", ".price-save-btn", function () {
        savePrice($(this));
    });

    // 매입/판매 칸에 숫자를 칠 때마다 그 줄의 차익을 바로 다시 계산
    $("#priceList").on("input", ".price-input", function () {
        updateMargin($(this).closest("tr"));
    });

    // 입력 칸에서 Enter = 그 줄 저장
    $("#priceList").on("keydown", ".price-input", function (event) {
        if (event.key === "Enter") {
            savePrice($(this).closest("tr").find(".price-save-btn"));
        }
    });
});

// 부품 목록과 시세를 같이 불러오기
function loadAll() {
    $.when(
        $.ajax({ url: "/api/v1/market-prices/models", type: "GET" }),
        $.ajax({ url: "/api/v1/market-prices", type: "GET" })
    ).done(function (modelRes, priceRes) {
        modelList = modelRes[0];
        priceRes[0].forEach(function (p) {
            priceMap[p.modelId] = { price: p.price, sellPrice: p.sellPrice };
        });
        renderPriceList();
    }).fail(function (xhr) {
        if (xhr.status === 401 || xhr.status === 403) {
            alert("로그인이 필요합니다. 로그인해 주세요.");
            // 확인(또는 Enter)을 누르면 로그인 창으로 이동
            location.href = "/html/ss/login.html";
        } else {
            alert("목록을 불러오지 못했습니다. (" + xhr.status + ")");
        }
    });
}

// 조건에 맞는 부품만 표에 그리기
function renderPriceList() {
    const type = $("#filterType").val();
    const keyword = $("#filterKeyword").val().trim().toLowerCase();
    const pricedOnly = $("#filterPriced").is(":checked");
    const unpricedOnly = $("#filterUnpriced").is(":checked");

    const $tbody = $("#priceList");
    $tbody.empty();

    const filtered = modelList.filter(function (m) {
        if (type && m.itemType !== type) return false;
        if (keyword && m.modelName.toLowerCase().indexOf(keyword) === -1) return false;
        if (pricedOnly && !hasAnyPrice(m.modelId)) return false;
        if (unpricedOnly && hasAnyPrice(m.modelId)) return false;
        return true;
    });

    if (filtered.length === 0) {
        $tbody.append('<tr><td colspan="6">조건에 맞는 부품이 없습니다.</td></tr>');
        return;
    }

    filtered.forEach(function (m) {
        const saved = priceMap[m.modelId] || {};
        const $row = $("<tr>");

        // 맵에 없는 종류면 코드 그대로 보여준다
        $row.append($("<td>").text(TYPE_LABEL[m.itemType] || m.itemType));
        $row.append($("<td>").text(m.modelName));

        // 매입 시세 칸
        const $buy = $('<input type="number" class="price-input buy-input" min="0" placeholder="미입력">')
            .val(saved.price == null ? "" : saved.price);
        $row.append($("<td>").append($buy));

        // 판매 시세 칸
        const $sell = $('<input type="number" class="price-input sell-input" min="0" placeholder="미입력">')
            .val(saved.sellPrice == null ? "" : saved.sellPrice);
        $row.append($("<td>").append($sell));

        // 차익 (판매 - 매입): 둘 다 있을 때만 표시
        $row.append($('<td class="price-margin">'));

        const $btn = $('<button type="button" class="price-save-btn">저장</button>')
            .data("modelId", m.modelId);
        $row.append($("<td>").append($btn));

        $tbody.append($row);
        updateMargin($row);
    });
}

// 매입이나 판매 중 하나라도 저장돼 있으면 true
function hasAnyPrice(modelId) {
    const p = priceMap[modelId];
    return !!p && (p.price != null || p.sellPrice != null);
}

// 칸의 글자 -> 숫자. 비어 있으면 null, 잘못된 값이면 NaN
function readPrice(text) {
    if (text === "") return null;
    const n = Number(text);
    return (Number.isInteger(n) && n >= 0) ? n : NaN;
}

// 그 줄의 차익 칸 다시 그리기 (아직 저장 안 한 입력값 기준)
function updateMargin($row) {
    const buy = readPrice($row.find(".buy-input").val());
    const sell = readPrice($row.find(".sell-input").val());
    const $cell = $row.find(".price-margin");

    $cell.removeClass("margin-plus margin-minus");

    if (buy == null || sell == null || isNaN(buy) || isNaN(sell)) {
        $cell.text("-");
        return;
    }

    const margin = sell - buy;
    $cell.text((margin > 0 ? "+" : "") + margin.toLocaleString());
    $cell.addClass(margin >= 0 ? "margin-plus" : "margin-minus");
}

// 한 줄 저장
function savePrice($btn) {
    const modelId = $btn.data("modelId");
    const $row = $btn.closest("tr");
    const buy = readPrice($row.find(".buy-input").val());
    const sell = readPrice($row.find(".sell-input").val());

    // 빈 칸은 "미입력"(null)으로 저장된다. 숫자가 이상할 때만 막는다
    if (isNaN(buy) || isNaN(sell)) {
        alert("시세는 0원 이상의 숫자로 입력해 주세요. (모르면 비워두세요)");
        return;
    }

    $btn.prop("disabled", true);

    $.ajax({
        url: "/api/v1/market-prices/" + modelId,
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({ price: buy, sellPrice: sell }),
        success: function (res) {
            priceMap[res.modelId] = { price: res.price, sellPrice: res.sellPrice };
            $btn.text("저장됨");
            setTimeout(function () { $btn.text("저장"); }, 1200);
        },
        error: function (xhr) {
            if (xhr.status === 401 || xhr.status === 403) {
                alert("로그인이 필요합니다. 로그인해 주세요.");
                // 확인(또는 Enter)을 누르면 로그인 창으로 이동
                location.href = "/html/ss/login.html";
            } else {
                alert("저장에 실패했습니다. (" + xhr.status + ")");
            }
        },
        complete: function () {
            $btn.prop("disabled", false);
        }
    });
}