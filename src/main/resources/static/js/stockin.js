// 매입부품 등록 화면 (관리자만)
// 왼쪽에서 부품 검색 → 담기 → 수량/매입가 확인 → [입고 등록] → 확인 창 → 한 번에 입고
//
// "안 끊기게" 하기 위한 장치 2가지
// 1) 찾는 부품이 없으면 이 화면 안에서 바로 새 부품 추가 → 자동으로 담김 (화면 이동 없음)
// 2) 담은 목록, 구매일, 메모를 브라우저에 자동 임시저장 (localStorage)
//    새로고침, 뒤로가기, 로그인 만료 후 다시 와도 그대로 남아 있다. 입고 성공했을 때만 지운다.

const DRAFT_KEY = "smartrig.stockinDraft";
const MAX_SHOW = 30;

// 종류 코드 -> 화면 이름
const TYPE_LABEL = {
    CPU: "CPU", BOARD: "메인보드", RAM: "램", POWER: "파워", CASE: "케이스",
    SSD: "SSD", HDD: "HDD", VGA: "그래픽카드", KEYBOARD: "키보드",
    MOUSE: "마우스", SPEAKER: "스피커", MONITOR: "모니터"
};

const SOCKETS = ["LGA1155", "LGA1150", "LGA1151", "LGA1151-v2", "LGA1200", "LGA1700", "AM4", "AM5"];
const CPU_MAKERS = ["Intel", "AMD"];

let modelList = [];      // 전체 부품 이름 목록
const buyPriceMap = {};  // modelId -> 매입 시세 (매입가 자동 채우기용)
let partFilter;          // 부품 찾기의 규격·회사 버튼 (partFilter.js)
let boardPicker;         // 메인보드 제조사/세대/칩셋 선택 칸 (boardPicker.js)
let cart = [];           // { modelId, name, type, quantity, unitPrice(숫자 또는 null) }

$(function () {
    // 구매일 기본값: 오늘
    $("#purchaseDate").val(todayText());

    // 소켓 선택칸 채우기
    SOCKETS.forEach(function (s) {
        $("#newCpuSocket").append($("<option>").val(s).text(s));
    });
    $("#newCpuSocket").val("LGA1150");

    boardPicker = createBoardPicker($("#newBoardPicker"), updateNewNamePreview);

    partFilter = createPartFilter($("#partFilter"), function () { return modelList; }, renderModelList);
    partFilter.setType($("#filterType").val());

    restoreDraft();   // 임시저장 불러오기 (먼저 해야 목록이 바로 보인다)
    loadAll();

    // 검색
    $("#filterType").on("change", function () {
        partFilter.setType($(this).val());   // 램이면 규격·회사 버튼이 나온다
        renderModelList();
    });
    $("#filterKeyword").on("input", renderModelList);

    // 담기
    $("#modelList").on("click", ".buy-add-btn", function () {
        addToCart($(this).data("model"));
    });

    // 수량, 매입가 고치기 (input: 칠 때마다 합계 갱신 / change: 다 치고 나면 값 정리)
    $("#cartList").on("input", ".stockin-qty, .stockin-price", function () {
        readCartRow($(this).closest("li"));
        updateTotal();
        saveDraft();
    });
    $("#cartList").on("change", ".stockin-qty", function () {
        renderCart();   // 0이나 빈칸이면 1로 정리된 값 다시 그리기
    });

    // 삭제, 모두 비우기
    $("#cartList").on("click", ".buy-remove-btn", function () {
        cart.splice($(this).closest("li").data("idx"), 1);
        renderCart();
        updateTotal();
        saveDraft();
    });
    $("#btnClearCart").on("click", function () {
        if (cart.length > 0 && !confirm("담은 부품을 모두 비울까요?")) return;
        cart = [];
        renderCart();
        updateTotal();
        saveDraft();
    });

    // 구매일, 메모도 임시저장
    $("#purchaseDate, #stockinMemo").on("input change", saveDraft);

    // 새 부품 추가
    $("#btnShowNewPart").on("click", openNewPartForm);
    $("#btnCancelNewPart").on("click", closeNewPartForm);
    $("#newType").on("change", switchNewPartType);
    $("#newSeries").on("change", switchCpuMaker);   // 시리즈를 고르면 제조사·소켓·세대 예시를 맞춰 준다
    $("#newMaker, #newModel, #newType").on("input change", updateNewNamePreview);
    $("#btnSaveNewPart").on("click", saveNewPart);

    // 입고 등록
    $("#btnStockIn").on("click", submitStockIn);

    renderCart();
    updateTotal();
});

// ===== 데이터 불러오기 =====

// 부품 이름 목록 + 매입 시세를 같이 불러온다
function loadAll() {
    $.when(
        $.ajax({ url: "/api/v1/market-prices/models", type: "GET" }),
        $.ajax({ url: "/api/v1/market-prices", type: "GET" })
    ).done(function (modelRes, priceRes) {
        modelList = modelRes[0];
        partFilter.refresh();
        priceRes[0].forEach(function (p) {
            if (p.price != null) buyPriceMap[p.modelId] = p.price;
        });
        renderModelList();
    }).fail(function (xhr) {
        handleError(xhr, "목록을 불러오지 못했습니다.");
    });
}

// ===== 왼쪽: 검색 =====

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
        $ul.append('<li class="buy-empty">조건에 맞는 부품이 없습니다. 아래 [+ 새 부품 추가]로 바로 추가할 수 있어요.</li>');
        $("#btnShowNewPart").addClass("highlight");
        return;
    }
    $("#btnShowNewPart").removeClass("highlight");

    filtered.slice(0, MAX_SHOW).forEach(function (m) {
        const $li = $("<li>");
        $li.append($('<span class="stockin-type">').text(TYPE_LABEL[m.itemType] || m.itemType));
        $li.append($('<span class="buy-name">').text(m.modelName));
        $li.append($('<button type="button" class="buy-add-btn">담기</button>').data("model", m));
        $ul.append($li);
    });

    if (filtered.length > MAX_SHOW) {
        $ul.append('<li class="buy-empty">외 ' + (filtered.length - MAX_SHOW) + '개 (검색으로 좁혀 주세요)</li>');
    }
}

// ===== 오른쪽: 담은 부품 =====

// 담기: 이미 담은 부품이면 수량 +1, 처음이면 매입 시세로 매입가 자동 채움
function addToCart(m) {
    const found = cart.find(function (c) { return c.modelId === m.modelId; });
    if (found) {
        found.quantity += 1;
    } else {
        const price = buyPriceMap[m.modelId];
        cart.push({
            modelId: m.modelId,
            name: m.modelName,
            type: m.itemType,
            quantity: 1,
            unitPrice: (price === undefined) ? null : price
        });
    }
    renderCart();
    updateTotal();
    saveDraft();
}

function renderCart() {
    const $ul = $("#cartList").empty();

    if (cart.length === 0) {
        $ul.append('<li class="buy-empty">아직 담은 부품이 없습니다.</li>');
        return;
    }

    cart.forEach(function (c, idx) {
        const $li = $("<li>").data("idx", idx);
        const $name = $('<span class="buy-name">')
            .append($('<span class="stockin-type">').text(TYPE_LABEL[c.type] || c.type || ""))
            .append(document.createTextNode(c.name));
        $li.append($name);

        $li.append($('<label class="stockin-field">수량</label>')
            .append($('<input type="number" class="stockin-qty" min="1">').val(c.quantity)));

        $li.append($('<label class="stockin-field">개당 매입가</label>')
            .append($('<input type="number" class="stockin-price" min="0" placeholder="모르면 비움">')
                .val(c.unitPrice == null ? "" : c.unitPrice)));

        $li.append($('<button type="button" class="buy-remove-btn">삭제</button>'));
        $ul.append($li);
    });
}

// 화면 한 줄의 입력값을 cart에 반영
function readCartRow($li) {
    const c = cart[$li.data("idx")];
    if (!c) return;

    const qty = parseInt($li.find(".stockin-qty").val(), 10);
    c.quantity = (Number.isInteger(qty) && qty >= 1) ? qty : 1;

    const priceText = $li.find(".stockin-price").val();
    const price = Number(priceText);
    c.unitPrice = (priceText === "" || !Number.isInteger(price) || price < 0) ? null : price;
}

// 총 매입가 = 매입가 × 수량의 합 (매입가를 비운 줄은 빼고 몇 줄인지 알려줌)
function updateTotal() {
    let total = 0;
    let unpriced = 0;
    cart.forEach(function (c) {
        if (c.unitPrice == null) {
            unpriced++;
        } else {
            total += c.unitPrice * c.quantity;
        }
    });
    $("#stockinTotal").text(total.toLocaleString("ko-KR") + "원");
    $("#stockinNotice").text(unpriced > 0 ? "매입가를 비운 " + unpriced + "줄은 합계에서 빠졌어요" : "");
    $("#btnStockIn").prop("disabled", cart.length === 0);
}

// ===== 임시저장 =====

function saveDraft() {
    try {
        if (cart.length === 0 && !$("#stockinMemo").val()) {
            localStorage.removeItem(DRAFT_KEY);
            return;
        }
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
            cart: cart,
            purchaseDate: $("#purchaseDate").val(),
            memo: $("#stockinMemo").val()
        }));
    } catch (e) {
        // 브라우저가 저장을 막는 경우(시크릿 모드 등)엔 그냥 넘어간다
    }
}

function restoreDraft() {
    try {
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
        if (!draft || !Array.isArray(draft.cart)) return;
        cart = draft.cart;
        if (draft.purchaseDate) $("#purchaseDate").val(draft.purchaseDate);
        if (draft.memo) $("#stockinMemo").val(draft.memo);
        if (cart.length > 0) {
            $("#draftNotice").text("이전에 담아둔 " + cart.length + "줄을 불러왔어요. (입고 등록 전까지 자동으로 임시저장돼요)").show();
        }
    } catch (e) {
        localStorage.removeItem(DRAFT_KEY);
    }
}

function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* 무시 */ }
}

// ===== 새 부품 추가 (메인보드 / CPU) =====

function openNewPartForm() {
    // 검색창에 친 글자를 모델명에 미리 넣어준다 (방금 찾던 거니까)
    if (!$("#newModel").val()) {
        $("#newModel").val($("#filterKeyword").val().trim());
    }
    // 종류 필터가 CPU면 CPU로
    if ($("#filterType").val() === "CPU") {
        $("#newType").val("CPU");
    }
    switchNewPartType();
    $("#newPartForm").show();
    if ($("#newType").val() === "CPU") $("#newMaker").focus();
}

function closeNewPartForm() {
    $("#newMaker, #newGeneration, #newModel").val("");
    boardPicker.reset();
    $("#newPartForm").hide();
    updateNewNamePreview();
}

// 종류에 따라 입력칸 바꾸기
function switchNewPartType() {
    const isCpu = $("#newType").val() === "CPU";
    $(".new-board").toggle(!isCpu);
    $(".new-cpu").toggle(isCpu);

    const $list = $("#newMakerList").empty();
    CPU_MAKERS.forEach(function (m) {
        $list.append($("<option>").val(m));
    });

    // CPU 모델명 예시는 이미 등록된 CPU 이름에서 가져와 형식을 맞추게 한다
    if (isCpu) {
        const sample = modelList.find(function (m) { return m.itemType === "CPU"; });
        $("#newModel").attr("placeholder", sample ? "예: " + sample.modelName : "예: Core i5-9400");
    } else {
        $("#newModel").attr("placeholder", "예: H81H3-M4");
    }
    updateNewNamePreview();
}

// CPU 시리즈를 고르면 제조사·소켓·세대 예시를 거기에 맞춘다
//   AMD 시리즈(Athlon, Ryzen) -> 제조사 AMD, 소켓이 인텔(LGA)이면 AM4로
//   인텔 시리즈              -> 제조사 Intel, 소켓이 AMD(AM)면 LGA1150으로
// 세대: 인텔은 그대로(i5-9400 -> 9), 라이젠은 모델 번호 첫 자리(5600 -> 5, 3200G -> 3)
function switchCpuMaker() {
    const isAmd = /^(Athlon|Ryzen)/.test($("#newSeries").val());
    const socket = $("#newCpuSocket").val() || "";

    $("#newMaker").val(isAmd ? "AMD" : "Intel");
    if (isAmd && socket.indexOf("LGA") === 0) $("#newCpuSocket").val("AM4");
    if (!isAmd && socket.indexOf("AM") === 0) $("#newCpuSocket").val("LGA1150");

    $("#newGeneration").attr("placeholder", isAmd ? "예: 5600 -> 5" : "예: 9");
    $("#newModel").attr("placeholder", isAmd ? "예: Ryzen 5 5600" : $("#newModel").attr("placeholder"));
    updateNewNamePreview();
}

// 저장될 이름: 메인보드는 "제조사 + 모델명" (기존 보드와 같은 형식), CPU는 입력한 모델명 그대로
function newPartName() {
    const model = $("#newModel").val().trim();
    if ($("#newType").val() === "CPU") return model;
    return boardPicker ? boardPicker.boardName(model) : "";
}

function updateNewNamePreview() {
    $("#newNamePreview").text(newPartName() || "-");
}

function saveNewPart() {
    const type = $("#newType").val();
    const maker = $("#newMaker").val().trim();
    const model = $("#newModel").val().trim();
    const name = newPartName();

    let body;
    if (type === "BOARD") {
        body = boardPicker.toRequest(model);
        if (!body) return;   // 빠진 칸은 toRequest가 알려준다
    } else {
        const gen = $("#newGeneration").val().trim();
        if (!maker || !gen || !model) {
            alert("제조사, 세대, 모델명을 모두 입력해 주세요.");
            return;
        }
        body = {
            itemType: "CPU", manufacturer: maker, series: $("#newSeries").val(),
            generation: gen, socket: $("#newCpuSocket").val(),
            // 모델번호 = 모델명의 마지막 단어 (예: "Core i5-9400" -> "i5-9400")
            modelName: name, modelNumber: model.split(" ").pop()
        };
    }

    // 이미 같은 이름이 있으면 새로 만들지 않고 그걸 담는다 (중복 등록 방지)
    const same = modelList.find(function (m) {
        return m.itemType === type && m.modelName.toLowerCase() === name.toLowerCase();
    });
    if (same) {
        alert("[" + same.modelName + "]은(는) 이미 등록돼 있어서 그걸 담았어요.");
        addToCart(same);
        closeNewPartForm();
        return;
    }

    const $btn = $("#btnSaveNewPart").prop("disabled", true);

    $.ajax({
        url: "/model/v1/saveModel",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify(body),
        success: function (saved) {
            // 검색 목록에도 넣고, 바로 담는다
            const m = { modelId: saved.modelId, itemType: saved.itemType,
                        manufacturer: saved.manufacturer, series: saved.series, modelName: saved.modelName };
            modelList.push(m);
            addToCart(m);
            closeNewPartForm();
            renderModelList();
        },
        error: function (xhr) {
            handleError(xhr, "새 부품 추가에 실패했습니다.");
        },
        complete: function () {
            $btn.prop("disabled", false);
        }
    });
}

// ===== 입고 등록 =====

function submitStockIn() {
    if (cart.length === 0) return;

    // 칸에 남아 있는 최신 값까지 반영
    $("#cartList li").each(function () { readCartRow($(this)); });

    // 확인 창: 부품별 금액 + 총액
    let total = 0;
    let lines = "";
    cart.forEach(function (c) {
        const priceText = (c.unitPrice == null) ? "매입가 없음" : c.unitPrice.toLocaleString("ko-KR") + "원";
        lines += "- " + c.name + "  × " + c.quantity + "  (" + priceText + ")\n";
        if (c.unitPrice != null) total += c.unitPrice * c.quantity;
    });
    const memo = $("#stockinMemo").val().trim();
    const msg = "아래 " + cart.length + "줄을 입고할까요?\n\n" + lines
        + "\n총 매입가: " + total.toLocaleString("ko-KR") + "원"
        + (memo ? "\n메모: " + memo : "");
    if (!confirm(msg)) return;

    // 두 번째 확인: 계좌(자산 관리)에서 빠져나갈 금액
    // 기본값은 위 총 매입가(매입 시세로 채워지고, 줄마다 고친 값 포함). 여기서 또 고칠 수 있다.
    // 취소 -> 입고도 안 함 / 0 또는 빈칸 -> 입고만 하고 계좌는 그대로
    const amountText = prompt(
        "계좌에서 빠져나갈 금액을 확인해 주세요.\n\n"
        + "총 매입가: " + total.toLocaleString("ko-KR") + "원\n"
        + "실제로 낸 돈이 다르면 고쳐서 확인을 눌러 주세요.\n"
        + "(0 또는 빈칸이면 입고만 하고 계좌는 그대로 / 취소하면 입고도 안 해요)",
        String(total)
    );
    if (amountText === null) return;

    const cleaned = amountText.replace(/[,\s원]/g, "");   // "136,000원" 처럼 써도 되게
    const accountAmount = (cleaned === "") ? 0 : Number(cleaned);
    if (!Number.isInteger(accountAmount) || accountAmount < 0) {
        alert("금액은 0 이상의 숫자로 입력해 주세요.");
        return;
    }

    const $btn = $("#btnStockIn").prop("disabled", true);

    $.ajax({
        url: "/inventory/v1/stockInBulk",
        type: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            items: cart.map(function (c) {
                return { modelId: c.modelId, quantity: c.quantity, unitPrice: c.unitPrice };
            }),
            purchaseDate: $("#purchaseDate").val() || null,
            memo: memo || null,
            accountAmount: accountAmount
        }),
        success: function (res) {
            alert("입고 완료!\n" + res.lineCount + "줄, 총 " + res.totalQuantity + "개\n총 매입가: "
                + res.totalPrice.toLocaleString("ko-KR") + "원\n"
                + (accountAmount > 0
                    ? "계좌 출금: " + accountAmount.toLocaleString("ko-KR") + "원"
                    : "계좌는 그대로예요"));
            // 성공했을 때만 임시저장을 지운다
            cart = [];
            $("#stockinMemo").val("");
            $("#purchaseDate").val(todayText());
            $("#draftNotice").hide();
            clearDraft();
            renderCart();
            updateTotal();
        },
        error: function (xhr) {
            // 실패하면 서버가 전부 취소했으니 아무것도 안 들어갔다. 목록은 그대로 둔다.
            handleError(xhr, "입고에 실패했습니다. (아무것도 입고되지 않았어요)");
        },
        complete: function () {
            $btn.prop("disabled", cart.length === 0);
        }
    });
}

// ===== 공통 =====

function handleError(xhr, defaultMsg) {
    saveDraft();   // 어떤 경우든 담은 목록은 지킨다
    if (xhr.status === 401) {
        alert("로그인이 만료되었습니다.\n담은 목록은 임시저장돼 있어요. 다시 로그인한 뒤 [매입부품 등록]으로 오면 그대로 있어요.");
        location.href = "/html/ss/login.html";
    } else if (xhr.status === 403) {
        alert("관리자만 사용할 수 있습니다.");
    } else if (xhr.responseJSON && xhr.responseJSON.message) {
        alert(defaultMsg + "\n" + xhr.responseJSON.message);
    } else {
        alert(defaultMsg + " (" + xhr.status + ")");
    }
}

// 오늘 날짜 "2026-12-05"
function todayText() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + mm + "-" + dd;
}
