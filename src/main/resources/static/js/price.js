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

    // 종류가 바뀌면 세부 분류 버튼을 새로 만든다 (고른 것도 초기화)
    $("#filterType").on("change", function () {
        renderSubFilters();
        renderPriceList();
    });

    // 세부 분류 버튼: 같은 줄(같은 기준)에서는 하나만 선택
    $("#subFilters").on("click", ".sub-chip", function () {
        const field = $(this).attr("data-field");
        subSelected[field] = $(this).attr("data-value");   // attr: "10" 같은 값도 글자 그대로
        $(this).addClass("active").siblings(".sub-chip").removeClass("active");
        renderPriceList();
    });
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

        // 종류 -> 세대(낮은 것부터) -> 이름 순서로 정렬 (CPU가 세대별로 모여 보이게)
        modelList.sort(function (a, b) {
            if (a.itemType !== b.itemType) return a.itemType < b.itemType ? -1 : 1;
            const ga = genNumber(a), gb = genNumber(b);
            if (ga !== gb) return ga - gb;
            return a.modelName.localeCompare(b.modelName, "ko");
        });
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

        // 세부 분류 (값이 ""면 그 줄은 "전체")
        for (const field in subSelected) {
            if (subSelected[field] !== "" && subValue(m, field) !== subSelected[field]) return false;
        }

        // 이름 + 세대("3세대")로 검색 -> "3세대"라고 쳐도 찾아진다
        const searchText = (m.modelName + " " + genLabel(m)).toLowerCase();
        if (keyword && searchText.indexOf(keyword) === -1) return false;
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
        // 부품 이름 앞에 세대 표시 (예: [3세대] 셀러론 G1610)
        const $name = $("<td>");
        const gen = genLabel(m);
        if (gen) {
            $name.append($('<span class="price-gen">').text(gen));
        }
        $name.append(document.createTextNode(m.modelName));
        $row.append($name);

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

// ===== 세부 분류 =====
// 종류별로 어떤 기준으로 나눌지. 버튼은 실제 데이터에 있는 값으로만 만든다
//   field: MODEL의 어느 칸으로 나눌지 / label: 줄 앞에 붙는 이름
const SUB_FILTERS = {
    CPU: [{ field: "generation", label: "세대" }],
    BOARD: [{ field: "socket", label: "소켓·세대" }],
    RAM: [{ field: "generation", label: "종류" }, { field: "manufacturer", label: "브랜드" }]
    // 나머지 종류는 아래 DEFAULT_SUB_FILTER (제조사)
};
const DEFAULT_SUB_FILTER = [{ field: "manufacturer", label: "제조사" }];

// 보드 소켓 -> 대응하는 CPU 세대 (버튼에 같이 표시, 순서도 이 순서)
const SOCKET_GEN = {
    LGA775: "구형",
    LGA1155: "2·3세대",
    LGA1150: "4세대",
    LGA1151: "6~9세대",
    LGA1200: "10·11세대",
    LGA1700: "12~14세대",
    AM3: "AMD 구형",
    AM4: "AMD 라이젠",
    AM5: "AMD 라이젠 7000~"
};

// 램 종류 순서 (오래된 것부터)
const RAM_GEN_ORDER = ["고철", "DDR2", "DDR3", "DDR4", "DDR5"];

const NONE = "__NONE__";     // 값이 비어 있는 부품
let subSelected = {};       // field -> 고른 값 ("" = 전체)

// 부품의 그 칸 값 (비어 있으면 NONE)
function subValue(m, field) {
    const v = (m[field] == null ? "" : String(m[field])).trim();
    return v === "" ? NONE : v;
}

// 버튼에 보일 글자
function subLabel(field, value) {
    if (value === NONE) return "미지정";
    if (field === "generation" && /^\d+$/.test(value)) return value + "세대";
    if (field === "socket" && SOCKET_GEN[value]) return value + " · " + SOCKET_GEN[value];
    return value;
}

// 버튼 순서
function subSortKey(field, value) {
    if (value === NONE) return [2, 0, ""];
    if (field === "generation" && /^\d+$/.test(value)) return [0, parseInt(value, 10), ""];
    if (field === "generation" && RAM_GEN_ORDER.indexOf(value) !== -1) return [0, RAM_GEN_ORDER.indexOf(value), ""];
    if (field === "socket" && SOCKET_GEN[value]) return [0, Object.keys(SOCKET_GEN).indexOf(value), ""];
    return [1, 0, value];
}

function compareSubKey(a, b) {
    for (let i = 0; i < 2; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return a[2].localeCompare(b[2], "ko");
}

// 고른 종류에 맞춰 세부 분류 버튼 줄 만들기
function renderSubFilters() {
    const type = $("#filterType").val();
    const $box = $("#subFilters").empty();
    subSelected = {};

    if (!type) return;   // "전체"일 때는 세부 분류 없음

    const ofType = modelList.filter(function (m) { return m.itemType === type; });
    const rules = SUB_FILTERS[type] || DEFAULT_SUB_FILTER;

    rules.forEach(function (rule) {
        // 값별 개수 세기
        const counts = {};
        ofType.forEach(function (m) {
            const v = subValue(m, rule.field);
            counts[v] = (counts[v] || 0) + 1;
        });

        const values = Object.keys(counts);
        if (values.length < 2) return;   // 나눌 게 없으면 줄을 안 만든다

        values.sort(function (a, b) {
            return compareSubKey(subSortKey(rule.field, a), subSortKey(rule.field, b));
        });

        subSelected[rule.field] = "";

        const $row = $('<div class="sub-row">')
            .append($('<span class="sub-label">').text(rule.label));

        $row.append(
            $('<button type="button" class="sub-chip active">')
                .attr("data-field", rule.field).attr("data-value", "")
                .text("전체")
        );

        values.forEach(function (v) {
            $row.append(
                $('<button type="button" class="sub-chip">')
                    .attr("data-field", rule.field).attr("data-value", v)
                    .text(subLabel(rule.field, v))
            );
        });

        $box.append($row);
    });
}

// 세대 표시 글자
//  - 숫자만 있으면 "3세대" (CPU)
//  - 그 밖의 값(DDR4 등)은 이름에 이미 안 들어 있을 때만 그대로
//  - 없으면 빈 글자
function genLabel(m) {
    const g = (m.generation || "").trim();
    if (!g) return "";
    if (/^\d+$/.test(g)) return g + "세대";
    return m.modelName.toLowerCase().indexOf(g.toLowerCase()) === -1 ? g : "";
}

// 정렬용 세대 숫자 (없으면 맨 뒤로)
function genNumber(m) {
    const n = parseInt(m.generation, 10);
    return isNaN(n) ? 9999 : n;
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