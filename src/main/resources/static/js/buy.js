let modelList = [];
let cart = [];   // { modelId, name, quantity }
const MAX_SHOW = 30;
let partFilter;   // 규격·회사 버튼 (partFilter.js)

$(function () {
    partFilter = createPartFilter($("#partFilter"), function () { return modelList; }, renderModelList);
    partFilter.setType($("#filterType").val());

    loadModels();

    $("#filterType").on("change", function () {
        partFilter.setType($(this).val());   // 램이면 규격·회사 버튼이 나온다
        renderModelList();
    });
    $("#filterKeyword").on("input", renderModelList);

    // 담기
    $("#modelList").on("click", ".buy-add-btn", function () {
        addToCart($(this).data("model"));
    });

    // 수량 변경, 삭제
    $("#cartList").on("change", ".buy-qty", function () {
        const idx = $(this).data("idx");
        const qty = parseInt($(this).val(), 10);
        cart[idx].quantity = (Number.isInteger(qty) && qty >= 1) ? qty : 1;
        renderCart();
        calcTotal();
    });
    $("#cartList").on("click", ".buy-remove-btn", function () {
        cart.splice($(this).data("idx"), 1);
        renderCart();
        calcTotal();
    });

    $("#btnClearCart").on("click", function () {
        cart = [];
        renderCart();
        calcTotal();
    });

    renderCart();
});

// 부품 이름 목록 (가격은 없음)
function loadModels() {
    $.ajax({
        url: "/api/v1/market-prices/models",
        type: "GET",
        success: function (list) {
            modelList = list;
            partFilter.refresh();
            renderModelList();
        },
        error: handleError
    });
}

// 검색 결과 그리기 (너무 많으면 앞에서 30개만)
function renderModelList() {
    const type = $("#filterType").val();
    const keyword = $("#filterKeyword").val().trim().toLowerCase();
    const $ul = $("#modelList").empty();

    if (type === "" && keyword === "") {
        $ul.append('<li class="buy-empty">종류를 고르거나 이름을 검색해 주세요.</li>');
        return;
    }

    const filtered = modelList.filter(function (m) {
        if (type && m.itemType !== type) return false;
        if (!partFilter.match(m)) return false;   // 규격·회사 버튼
        if (keyword && m.modelName.toLowerCase().indexOf(keyword) === -1) return false;
        return true;
    });

    if (filtered.length === 0) {
        $ul.append('<li class="buy-empty">조건에 맞는 부품이 없습니다.</li>');
        return;
    }

    filtered.slice(0, MAX_SHOW).forEach(function (m) {
        const $li = $("<li>");
        $li.append($('<span class="buy-name">').text(m.modelName));
        $li.append($('<button type="button" class="buy-add-btn">담기</button>').data("model", m));
        $ul.append($li);
    });

    if (filtered.length > MAX_SHOW) {
        $ul.append('<li class="buy-empty">외 ' + (filtered.length - MAX_SHOW) + '개 (검색으로 좁혀 주세요)</li>');
    }
}

// 담기 (이미 있으면 수량 +1)
function addToCart(m) {
    const found = cart.find(function (c) { return c.modelId === m.modelId; });
    if (found) {
        found.quantity += 1;
    } else {
        cart.push({ modelId: m.modelId, name: m.modelName, quantity: 1 });
    }
    renderCart();
    calcTotal();
}

// 담은 부품 그리기
function renderCart() {
    const $ul = $("#cartList").empty();

    if (cart.length === 0) {
        $ul.append('<li class="buy-empty">아직 담은 부품이 없습니다.</li>');
        return;
    }

    cart.forEach(function (c, idx) {
        const $li = $("<li>");
        $li.append($('<span class="buy-name">').text(c.name));
        $li.append($('<input type="number" class="buy-qty" min="1">').val(c.quantity).data("idx", idx));
        $li.append($('<button type="button" class="buy-remove-btn">삭제</button>').data("idx", idx));
        $ul.append($li);
    });
}

// 총 매입 시세 계산 (서버가 합계만 내려줌)
function calcTotal() {
    if (cart.length === 0) {
        $("#buyTotal").text("0원");
        $("#buyNotice").text("");
        return;
    }

    $.ajax({
        url: "/api/v1/market-prices/total",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            items: cart.map(function (c) {
                return { modelId: c.modelId, quantity: c.quantity };
            })
        }),
        success: function (res) {
            $("#buyTotal").text(res.totalPrice.toLocaleString("ko-KR") + "원");
            $("#buyNotice").text(res.unpricedCount > 0
                ? "시세가 없는 부품 " + res.unpricedCount + "개는 합계에서 빠졌어요"
                : "");
        },
        error: handleError
    });
}

function handleError(xhr) {
    if (xhr.status === 401 || xhr.status === 403) {
        alert("로그인이 필요합니다. 로그인해 주세요.");
        // 확인(또는 Enter)을 누르면 로그인 창으로 이동
        location.href = "/html/ss/login.html";
    } else {
        alert("요청에 실패했습니다. (" + xhr.status + ")");
    }
}