let modelList = [];     // 부품 목록
const priceMap = {};    // modelId -> 시세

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
    $("#filterPriced").on("change", renderPriceList);

    // 저장 버튼 (표가 다시 그려져도 동작하도록 위임)
    $("#priceList").on("click", ".price-save-btn", function () {
        savePrice($(this));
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
            priceMap[p.modelId] = p.price;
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

    const $tbody = $("#priceList");
    $tbody.empty();

    const filtered = modelList.filter(function (m) {
        if (type && m.itemType !== type) return false;
        if (keyword && m.modelName.toLowerCase().indexOf(keyword) === -1) return false;
        if (pricedOnly && priceMap[m.modelId] === undefined) return false;
        return true;
    });

    if (filtered.length === 0) {
        $tbody.append('<tr><td colspan="4">조건에 맞는 부품이 없습니다.</td></tr>');
        return;
    }

    filtered.forEach(function (m) {
        const price = priceMap[m.modelId];
        const $row = $("<tr>");

        // 맵에 없는 종류면 코드 그대로 보여준다
        $row.append($("<td>").text(TYPE_LABEL[m.itemType] || m.itemType));
        $row.append($("<td>").text(m.modelName));

        const $input = $('<input type="number" class="price-input" min="0" placeholder="미입력">')
            .val(price === undefined ? "" : price);
        $row.append($("<td>").append($input));

        const $btn = $('<button type="button" class="price-save-btn">저장</button>')
            .data("modelId", m.modelId);
        $row.append($("<td>").append($btn));

        $tbody.append($row);
    });
}

// 한 줄 저장
function savePrice($btn) {
    const modelId = $btn.data("modelId");
    const text = $btn.closest("tr").find(".price-input").val();

    if (text === "" || !Number.isInteger(Number(text)) || Number(text) < 0) {
        alert("시세를 0원 이상의 숫자로 입력해 주세요.");
        return;
    }

    $btn.prop("disabled", true);

    $.ajax({
        url: "/api/v1/market-prices/" + modelId,
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({ price: Number(text) }),
        success: function (res) {
            priceMap[res.modelId] = res.price;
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