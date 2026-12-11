// 판매 목록 화면
// - 손님: 목록만 본다
// - 관리자: PC 등록(부품 고르기 + 판매 시세 합계 + 재고 차감), 수정, 삭제
//
// PC 등록 화면에는 "판매 시세"만 보여준다. 매입가는 이 화면에 나오지 않는다.

// 지금 수정 중인 PC 번호 (null이면 새로 등록하는 중)
let editingPcId = null;

// 관리자인지 여부. 관리자일 때만 등록 폼, 수정/삭제 버튼을 보여준다.
// ※ 화면에서 숨기는 건 "편의"일 뿐이고, 진짜 막는 건 서버(SecurityConfig)다.
let isAdmin = false;

// ===== 부품 고르기 =====

// 고를 부품 종류 (화면 순서대로)
const PART_TYPES = [
    { type: "CPU", label: "CPU" },
    { type: "BOARD", label: "메인보드" },
    { type: "RAM", label: "램" },
    { type: "SSD", label: "SSD" },
    { type: "HDD", label: "HDD" },
    { type: "VGA", label: "그래픽카드" },
    { type: "POWER", label: "파워" },
    { type: "CASE", label: "케이스" },
    { type: "MONITOR", label: "모니터" },
    { type: "KEYBOARD", label: "키보드" },
    { type: "MOUSE", label: "마우스" },
    { type: "SPEAKER", label: "스피커" }
];

const DRAFT_KEY = "smartrig.pcDraft";

// ===== 호환 규칙 (CPU 소켓 기준) =====
// CPU(또는 메인보드)를 고르면 그 소켓에 맞는 부품만 검색 목록에 보여준다.
//   ram : 꽂을 수 있는 램 규격 (MODEL.generation 값과 같게)
//   m2  : M.2 SSD(NVMe, M.2 SATA)를 보여줄지. 3·4세대 보드는 M.2 슬롯이 없다고 본다.
// 여기 없는 소켓(예: 아직 안 넣은 AMD)은 거르지 않고 전부 보여준다.
const SOCKET_RULES = {
    "LGA1155":    { label: "인텔 2·3세대", ram: ["DDR3"], m2: false },
    "LGA1150":    { label: "인텔 4·5세대", ram: ["DDR3"], m2: false },
    "LGA1151":    { label: "인텔 6·7세대", ram: ["DDR4"], m2: true },
    "LGA1151-v2": { label: "인텔 8·9세대", ram: ["DDR4"], m2: true },
    "LGA1200":    { label: "인텔 10·11세대", ram: ["DDR4"], m2: true },
    "LGA1700":    { label: "인텔 12~14세대", ram: ["DDR4", "DDR5"], m2: true },
    "AM4":        { label: "AMD AM4", ram: ["DDR4"], m2: true },
    "AM5":        { label: "AMD AM5", ram: ["DDR5"], m2: true }
};

// 호환 규칙에 영향을 받는 줄 (CPU·보드를 바꾸면 이 줄들의 검색 목록을 다시 채운다)
const COMPAT_TYPES = ["CPU", "BOARD", "RAM", "SSD"];

// 마지막으로 검색 목록을 채운 기준 ("CPU소켓|보드소켓"). 바뀌었을 때만 다시 채운다
let lastCompatKey = null;

let optionsById = {};      // modelId -> { modelId, itemType, modelName, sellPrice, stock }
let optionsByType = {};    // itemType -> [옵션...]
let optionsLoaded = false;

// 줄마다 고른 부품: type -> { modelId, qty }
let picks = {};

// 스펙 칸을 직접 고쳤으면 true -> 더 이상 자동으로 덮어쓰지 않는다
let specsEdited = false;

// 페이지가 다 그려지면 실행
$(function () {
    // 관리자인지 먼저 확인하고, 그 결과에 맞게 목록을 그린다
    checkAdmin(loadPcList);

    buildPartRows();

    // + PC 등록 버튼: 입력 칸 펼치기/접기
    $("#btnShowPcForm").on("click", function () {
        if (editingPcId !== null) {
            // 수정 중이었다면 등록 모드로 바꿔서 연다
            resetPcForm();
            openCreateForm();
        } else if ($("#pcForm").is(":visible")) {
            $("#pcForm").hide();
        } else {
            openCreateForm();
        }
    });

    // 취소 버튼
    $("#btnCancelPc").on("click", function () {
        // 등록 중에 취소하면 적어둔 내용을 지울지 물어본다 (실수로 날리지 않게)
        if (editingPcId === null && hasDraftContent()
            && !confirm("적어둔 내용을 지울까요?\n(취소를 누르면 그대로 두고 폼만 닫아요)")) {
            $("#pcForm").hide();
            return;
        }
        if (editingPcId === null) clearDraft();
        resetPcForm();
    });

    // 저장 버튼
    $("#btnSavePc").on("click", savePc);

    // 수정 / 삭제 버튼 (표는 다시 그려지니까 위임 방식으로 연결)
    $("#pcList").on("click", ".pc-edit-btn", function () {
        startEditPc($(this).data("pc"));
    });
    $("#pcList").on("click", ".pc-delete-btn", function () {
        deletePc($(this));
    });

    // 부품 줄: 이름 고르기, 수량, 지우기, 판매 시세 바로 입력
    $("#partRows").on("input change", ".pc-part-input", function () {
        pickByName($(this).closest("tr"));
    });
    $("#partRows").on("input change", ".pc-part-qty", function () {
        const $tr = $(this).closest("tr");
        const qty = parseInt($(this).val(), 10);
        picks[$tr.data("type")].qty = (Number.isInteger(qty) && qty >= 1) ? qty : 1;
        refreshRow($tr);
        afterPartsChanged();
    });
    $("#partRows").on("click", ".pc-row-clear", function () {
        const $tr = $(this).closest("tr");
        $tr.find(".pc-part-input").val("");
        $tr.find(".pc-part-qty").val(1);
        picks[$tr.data("type")] = { modelId: null, qty: 1 };
        refreshRow($tr);
        afterPartsChanged();
    });
    $("#partRows").on("click", ".pc-sell-save", function () {
        saveSellPrice($(this).closest("tr"));
    });
    $("#partRows").on("keydown", ".pc-sell-input", function (event) {
        if (event.key === "Enter") saveSellPrice($(this).closest("tr"));
    });

    // 추천가를 판매가 칸에 넣기
    $("#btnUseRecommend").on("click", function () {
        $("#pcPrice").val(recommendTotal().total);
        updatePriceDiff();
        saveDraft();
    });

    // 스펙: 직접 고치면 자동 작성을 멈추고, 버튼으로 다시 자동 작성
    $("#pcSpecs").on("input", function () {
        specsEdited = true;
        saveDraft();
    });
    $("#btnAutoSpecs").on("click", function () {
        specsEdited = false;
        $("#pcSpecs").val(buildSpecs());
        saveDraft();
    });

    $("#pcName, #pcStatus").on("input change", saveDraft);
    $("#pcPrice").on("input", function () {
        updatePriceDiff();
        saveDraft();
    });
});

// 로그인 정보를 물어봐서 관리자(ROLE_ADMIN)인지 확인한다.
// 로그인 안 했거나 토큰이 만료됐으면 그냥 손님으로 보고 넘어간다 (에러 alert 없음)
function checkAdmin(next) {
    $.ajax({
        url: "/login/v1/loginInfo",
        type: "POST",
        dataType: "JSON"
    }).done(function (res) {
        const roles = (res && res.data && res.data.roles) ? res.data.roles.split(",") : [];
        isAdmin = roles.indexOf("ROLE_ADMIN") !== -1;
    }).always(function () {
        // 관리자면 등록 버튼, 관리 칸을 보여준다
        $(".admin-only").toggle(isAdmin);
        next();
    });
}

// ===== 등록 폼 열기/닫기 =====

function openCreateForm() {
    editingPcId = null;
    $("#pcFormTitle").text("PC 등록");
    $("#partSection, #btnAutoSpecs").show();
    $("#editPartNotice").hide();
    $("#pcForm").show();

    // 부품 목록을 처음 열 때 한 번 불러온다 (판매 시세, 재고 포함)
    loadPartOptions(function () {
        restoreDraft();
        refreshAllRows();
        afterPartsChanged();
        $("#pcName").focus();
    });
}

// 입력 칸 비우고 접기 (등록 모드로 복귀)
function resetPcForm() {
    editingPcId = null;
    $("#pcFormTitle").text("PC 등록");
    $("#pcName").val("");
    $("#pcSpecs").val("");
    $("#pcPrice").val("");
    $("#pcStatus").val("SALE");
    $("#pcDraftNotice").hide();
    $("#priceDiff").text("");
    specsEdited = false;
    PART_TYPES.forEach(function (p) { picks[p.type] = { modelId: null, qty: 1 }; });
    $("#partRows .pc-part-input").val("");
    $("#partRows .pc-part-qty").val(1);
    refreshAllRows();
    $("#pcForm").hide();
}

// 수정 시작: 이름, 스펙, 가격, 상태만 고친다 (부품 구성은 못 바꿈)
function startEditPc(pc) {
    editingPcId = pc.pcId;
    $("#pcFormTitle").text("PC 수정");
    $("#partSection, #btnAutoSpecs").hide();
    $("#editPartNotice").show();
    $("#pcDraftNotice").hide();
    $("#priceDiff").text("");
    $("#pcName").val(pc.name);
    $("#pcSpecs").val(pc.specs);
    $("#pcPrice").val(pc.price);
    $("#pcStatus").val(pc.status);
    $("#pcForm").show();
    $("#pcName").focus();
}

// ===== 부품 고르기 =====

// 12줄 만들기 (종류마다 검색용 datalist 하나씩)
function buildPartRows() {
    const $tbody = $("#partRows").empty();

    PART_TYPES.forEach(function (p) {
        picks[p.type] = { modelId: null, qty: 1 };

        const listId = "dl-" + p.type;
        const $tr = $("<tr>").attr("data-type", p.type);

        $tr.append($('<td class="pc-part-type">').text(p.label));
        $tr.append($("<td>")
            .append($('<input type="text" class="pc-part-input" autocomplete="off">')
                .attr("list", listId)
                .attr("placeholder", p.label + " 이름 입력 (없으면 비움)"))
            .append($("<datalist>").attr("id", listId))
            .append($('<div class="pc-unknown">'))
            .append($('<div class="pc-compat-warn">')));
        $tr.append($("<td>").append($('<input type="number" class="pc-part-qty" min="1" value="1">')));
        $tr.append($('<td class="num pc-stock">'));
        $tr.append($('<td class="num pc-sell">'));
        $tr.append($('<td class="num pc-sub">'));
        $tr.append($("<td>").append($('<button type="button" class="pc-row-clear" title="이 줄 비우기">✕</button>')));

        $tbody.append($tr);
    });
}

// 부품 목록 불러오기 (판매 시세 + 재고). 한 번만 불러오고, 판매 시세를 저장하면 그 자리에서 고친다.
function loadPartOptions(done) {
    if (optionsLoaded) {
        done();
        return;
    }
    $.ajax({
        url: "/api/v1/pcs/part-options",
        type: "GET",
        dataType: "JSON",
        success: function (list) {
            optionsById = {};
            optionsByType = {};
            list.forEach(function (o) {
                optionsById[o.modelId] = o;
                (optionsByType[o.itemType] = optionsByType[o.itemType] || []).push(o);
            });
            PART_TYPES.forEach(function (p) { fillDatalist(p.type); });
            optionsLoaded = true;
            done();
        },
        error: function (xhr) {
            handleAdminError(xhr, "부품 목록을 불러오지 못했습니다.");
        }
    });
}

// 검색 목록 채우기: 재고 있는 것 + 고른 CPU(보드)와 호환되는 것만, 이름순
// (재고 없는 부품은 어차피 등록할 때 재고 부족으로 막히니까 목록에서 뺀다)
function fillDatalist(type) {
    const list = (optionsByType[type] || [])
        .filter(function (o) { return o.stock > 0 && isCompatible(type, o); })
        .sort(function (a, b) { return a.modelName.localeCompare(b.modelName); });
    const $dl = $("#dl-" + type).empty();
    list.forEach(function (o) {
        const sell = (o.sellPrice == null) ? "판매 시세 없음" : "판매 " + o.sellPrice.toLocaleString("ko-KR") + "원";
        $dl.append($("<option>").val(o.modelName).text("재고 " + o.stock + "개 · " + sell));
    });
}

// 입력한 이름과 정확히 같은 부품을 찾아서 고른다
function pickByName($tr) {
    const type = $tr.data("type");
    const name = $tr.find(".pc-part-input").val().trim().toLowerCase();
    const found = (optionsByType[type] || []).find(function (o) {
        return o.modelName.toLowerCase() === name;
    });
    picks[type].modelId = found ? found.modelId : null;
    refreshRow($tr);
    afterPartsChanged();
}

// 한 줄 다시 그리기: 재고, 판매 시세(없으면 바로 입력칸), 소계
function refreshRow($tr) {
    const type = $tr.data("type");
    const pick = picks[type];
    const o = pick.modelId ? optionsById[pick.modelId] : null;
    const typed = $tr.find(".pc-part-input").val().trim();

    $tr.find(".pc-unknown").text(!o && typed ? "목록에 없는 이름이에요. 목록에서 골라 주세요." : "");

    // 호환 경고: 저장을 막지는 않고 알려만 준다 (M.2 슬롯 있는 4세대 보드 같은 예외도 있으니까)
    $tr.find(".pc-compat-warn").text(o && !isCompatible(type, o) ? compatWarning(type) : "");

    const $stock = $tr.find(".pc-stock").empty();
    const $sell = $tr.find(".pc-sell").empty();
    const $sub = $tr.find(".pc-sub").empty();
    if (!o) return;

    // 재고: 모자라면 빨간색
    $stock.append($("<span>")
        .addClass(o.stock >= pick.qty ? "pc-stock-ok" : "pc-stock-low")
        .text(o.stock + "개"));

    if (o.sellPrice == null) {
        // 판매 시세가 없으면 여기서 바로 입력
        $sell.append($('<div class="pc-sell-edit">')
            .append($('<input type="number" class="pc-sell-input" min="0" placeholder="판매 시세">'))
            .append($('<button type="button" class="pc-mini-btn pc-sell-save">저장</button>')));
        $sub.append($('<span class="pc-muted">').text("-"));
    } else {
        $sell.text(o.sellPrice.toLocaleString("ko-KR") + "원");
        $sub.text((o.sellPrice * pick.qty).toLocaleString("ko-KR") + "원");
    }
}

function refreshAllRows() {
    $("#partRows tr").each(function () { refreshRow($(this)); });
}

// 판매 시세 바로 입력 -> 판매 시세만 저장 (매입 시세는 건드리지 않음)
function saveSellPrice($tr) {
    const pick = picks[$tr.data("type")];
    const text = $tr.find(".pc-sell-input").val();
    const price = Number(text);

    if (text === "" || !Number.isInteger(price) || price < 0) {
        alert("판매 시세를 0원 이상의 숫자로 입력해 주세요.");
        return;
    }

    const $btn = $tr.find(".pc-sell-save").prop("disabled", true);

    $.ajax({
        url: "/api/v1/market-prices/" + pick.modelId + "/sell-price",
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({ sellPrice: price }),
        success: function (res) {
            const o = optionsById[res.modelId];
            o.sellPrice = res.sellPrice;
            fillDatalist(o.itemType);
            refreshRow($tr);
            afterPartsChanged();
        },
        error: function (xhr) {
            handleAdminError(xhr, "판매 시세 저장에 실패했습니다.");
        },
        complete: function () {
            $btn.prop("disabled", false);
        }
    });
}

// 고른 부품 목록 [{ type, label, option, qty }]
function selectedParts() {
    const result = [];
    PART_TYPES.forEach(function (p) {
        const pick = picks[p.type];
        if (pick.modelId && optionsById[pick.modelId]) {
            result.push({ type: p.type, label: p.label, option: optionsById[pick.modelId], qty: pick.qty });
        }
    });
    return result;
}

// 추천 판매가 = 판매 시세 × 수량 합계 (판매 시세 없는 부품 수도 같이)
function recommendTotal() {
    let total = 0;
    let missing = 0;
    selectedParts().forEach(function (s) {
        if (s.option.sellPrice == null) {
            missing++;
        } else {
            total += s.option.sellPrice * s.qty;
        }
    });
    return { total: total, missing: missing };
}

// 스펙 자동 작성: "Celeron G1840 / ECS H81H3-M4 / 외산 DDR3 4GB ... ×2 / ..."
function buildSpecs() {
    return selectedParts().map(function (s) {
        return s.option.modelName + (s.qty > 1 ? " ×" + s.qty : "");
    }).join(" / ");
}

// ===== 호환 =====

// 고른 부품 옵션 (없으면 null)
function pickedOption(type) {
    const pick = picks[type];
    return (pick && pick.modelId) ? (optionsById[pick.modelId] || null) : null;
}

// 이 줄을 거를 때 쓸 소켓
//   CPU 줄  -> 고른 보드의 소켓 (보드를 먼저 골랐을 때)
//   보드 줄 -> 고른 CPU의 소켓
//   램·SSD  -> CPU 소켓, CPU를 안 골랐으면 보드 소켓
function contextSocket(type) {
    const cpu = pickedOption("CPU");
    const board = pickedOption("BOARD");
    const cpuSocket = cpu ? cpu.socket : null;
    const boardSocket = board ? board.socket : null;

    if (type === "CPU") return boardSocket;
    if (type === "BOARD") return cpuSocket;
    return cpuSocket || boardSocket;
}

// M.2 SSD인지 (NVMe, M.2 SATA). 종류 칸이나 이름에 써 있는 걸로 판단
function isM2(o) {
    return /nvme|m\.2/i.test((o.generation || "") + " " + o.modelName);
}

// 이 부품이 지금 고른 CPU(보드)와 맞는지. 기준이 없으면(아무것도 안 골랐으면) 전부 OK
function isCompatible(type, o) {
    if (COMPAT_TYPES.indexOf(type) === -1) return true;

    const socket = contextSocket(type);
    if (!socket) return true;

    if (type === "CPU" || type === "BOARD") {
        return !o.socket || o.socket === socket;   // 소켓이 비어 있는 부품은 판단 못 하니 보여준다
    }

    const rule = SOCKET_RULES[socket];
    if (!rule) return true;   // 규칙 없는 소켓은 거르지 않음

    if (type === "RAM") return rule.ram.indexOf(o.generation) !== -1;
    if (type === "SSD") return rule.m2 || !isM2(o);
    return true;
}

// 맞지 않는 부품을 직접 입력해서 골랐을 때 보여줄 경고
function compatWarning(type) {
    const socket = contextSocket(type);
    const rule = SOCKET_RULES[socket];
    const base = socket + (rule ? " (" + rule.label + ")" : "");

    if (type === "CPU") return "고른 메인보드(" + base + ")와 소켓이 달라요.";
    if (type === "BOARD") return "고른 CPU(" + base + ")와 소켓이 달라요.";
    if (type === "RAM") return base + "은(는) " + rule.ram.join("/") + "만 꽂을 수 있어요.";
    if (type === "SSD") return base + "은(는) M.2 슬롯이 없어요. SATA SSD를 골라 주세요.";
    return "";
}

// CPU·보드가 바뀌었으면 호환 줄들의 검색 목록을 다시 채우고, 경고·안내도 다시 그린다
function updateCompat() {
    const cpu = pickedOption("CPU");
    const board = pickedOption("BOARD");
    const key = (cpu ? cpu.socket : "") + "|" + (board ? board.socket : "");

    if (key !== lastCompatKey) {
        lastCompatKey = key;
        COMPAT_TYPES.forEach(fillDatalist);
        refreshAllRows();
    }

    // 표 아래 안내: 지금 무슨 기준으로 거르고 있는지
    const socket = contextSocket("RAM");
    const rule = SOCKET_RULES[socket];
    let hint = "재고 있는 부품만 목록에 나와요.";
    if (socket && rule) {
        hint = socket + " (" + rule.label + ") 기준: 맞는 CPU·보드, " + rule.ram.join("/") + " 램, "
            + (rule.m2 ? "SSD 전부" : "SATA SSD만") + " 목록에 나와요. (재고 있는 것만)";
    } else if (socket) {
        hint = socket + " 기준: 같은 소켓의 CPU·보드만 걸러요. (재고 있는 것만)";
    }
    $("#compatHint").text(hint);
}

// 부품이 바뀔 때마다: 호환 목록, 합계, 스펙(직접 안 고쳤으면), 판매가 차이, 임시저장
function afterPartsChanged() {
    updateCompat();
    const r = recommendTotal();
    $("#recommendTotal").text(r.total.toLocaleString("ko-KR") + "원");
    $("#recommendNotice").text(r.missing > 0 ? "판매 시세가 없는 부품 " + r.missing + "개는 빠졌어요" : "");

    if (!specsEdited) {
        $("#pcSpecs").val(buildSpecs());
    }
    updatePriceDiff();
    saveDraft();
}

// 판매가가 추천가보다 얼마나 높은지/낮은지
function updatePriceDiff() {
    if (editingPcId !== null) {
        $("#priceDiff").text("");
        return;
    }
    const text = $("#pcPrice").val();
    const r = recommendTotal();
    if (text === "" || r.total === 0) {
        $("#priceDiff").text("");
        return;
    }
    const diff = Number(text) - r.total;
    const sign = diff > 0 ? "+" : "";
    $("#priceDiff").text("추천가보다 " + sign + diff.toLocaleString("ko-KR") + "원");
}

// ===== 임시저장 (등록 중에만) =====

function hasDraftContent() {
    return $("#pcName").val().trim() !== "" || selectedParts().length > 0 || $("#pcPrice").val() !== "";
}

function saveDraft() {
    if (editingPcId !== null || !optionsLoaded) return;
    try {
        if (!hasDraftContent()) {
            localStorage.removeItem(DRAFT_KEY);
            return;
        }
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
            name: $("#pcName").val(),
            picks: picks,
            specs: $("#pcSpecs").val(),
            specsEdited: specsEdited,
            price: $("#pcPrice").val(),
            status: $("#pcStatus").val()
        }));
    } catch (e) {
        // 브라우저가 저장을 막는 경우엔 그냥 넘어간다
    }
}

function restoreDraft() {
    try {
        const d = JSON.parse(localStorage.getItem(DRAFT_KEY));
        if (!d) return;

        $("#pcName").val(d.name || "");
        $("#pcPrice").val(d.price || "");
        $("#pcStatus").val(d.status || "SALE");

        let count = 0;
        PART_TYPES.forEach(function (p) {
            const saved = d.picks && d.picks[p.type];
            const o = saved && saved.modelId ? optionsById[saved.modelId] : null;
            picks[p.type] = { modelId: o ? o.modelId : null, qty: (saved && saved.qty) || 1 };
            const $tr = $('#partRows tr[data-type="' + p.type + '"]');
            $tr.find(".pc-part-input").val(o ? o.modelName : "");
            $tr.find(".pc-part-qty").val(picks[p.type].qty);
            if (o) count++;
        });

        specsEdited = !!d.specsEdited;
        if (specsEdited) $("#pcSpecs").val(d.specs || "");

        if (count > 0 || d.name) {
            $("#pcDraftNotice").text("이전에 적어둔 내용을 불러왔어요. (등록 전까지 자동으로 임시저장돼요)").show();
        }
    } catch (e) {
        localStorage.removeItem(DRAFT_KEY);
    }
}

function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* 무시 */ }
}

// ===== 저장 =====

// PC 저장 (등록 또는 수정)
function savePc() {
    const name = $("#pcName").val().trim();
    const specs = $("#pcSpecs").val().trim();
    const priceText = $("#pcPrice").val();

    if (name === "") {
        alert("이름을 입력해 주세요.");
        $("#pcName").focus();
        return;
    }

    if (specs === "") {
        alert("스펙을 입력해 주세요. (부품을 고르면 자동으로 채워져요)");
        $("#pcSpecs").focus();
        return;
    }

    if (priceText === "" || !Number.isInteger(Number(priceText)) || Number(priceText) < 0) {
        alert("판매가를 0원 이상의 숫자로 입력해 주세요.");
        $("#pcPrice").focus();
        return;
    }

    const isEdit = editingPcId !== null;
    const parts = isEdit ? [] : selectedParts();

    // 이름은 쳤는데 목록에서 못 고른 줄이 있으면 막는다 (빠뜨린 줄 모르고 등록되지 않게)
    if (!isEdit && $("#partRows .pc-unknown").filter(function () { return $(this).text() !== ""; }).length > 0) {
        alert("목록에 없는 이름이 들어간 부품 줄이 있어요. 목록에서 고르거나 비워 주세요.");
        return;
    }

    // 등록일 때: 확인 창 (부품별 판매 시세 + 합계 + 재고 차감 안내)
    if (!isEdit) {
        let lines = "";
        parts.forEach(function (s) {
            const sell = (s.option.sellPrice == null)
                ? "판매 시세 없음"
                : (s.option.sellPrice * s.qty).toLocaleString("ko-KR") + "원";
            lines += "- " + s.label + ": " + s.option.modelName + (s.qty > 1 ? " ×" + s.qty : "") + "  (" + sell + ")\n";
        });
        const r = recommendTotal();
        const msg = "[" + name + "] 을(를) 등록할까요?\n\n"
            + (parts.length > 0 ? lines + "\n추천 판매가: " + r.total.toLocaleString("ko-KR") + "원\n" : "부품 없이 등록합니다.\n")
            + "판매가: " + Number(priceText).toLocaleString("ko-KR") + "원"
            + (parts.length > 0 ? "\n\n※ 등록하면 위 부품들의 재고가 빠집니다." : "");
        if (!confirm(msg)) return;
    }

    // 저장하는 동안 버튼을 잠가서 두 번 눌러 중복 저장되는 걸 막는다.
    $("#btnSavePc").prop("disabled", true);

    const body = {
        name: name,
        specs: specs,
        price: Number(priceText),
        status: $("#pcStatus").val()
    };
    if (!isEdit) {
        body.parts = parts.map(function (s) {
            return { modelId: s.option.modelId, quantity: s.qty };
        });
    }

    $.ajax({
        url: isEdit ? "/api/v1/pcs/" + editingPcId : "/api/v1/pcs",
        type: isEdit ? "PUT" : "POST",
        contentType: "application/json",
        data: JSON.stringify(body),
        success: function () {
            if (!isEdit) {
                clearDraft();
                optionsLoaded = false;   // 재고가 바뀌었으니 다음에 열 때 새로 불러온다
            }
            resetPcForm();
            loadPcList();   // 표 새로고침
        },
        error: function (xhr) {
            handleAdminError(xhr, "저장에 실패했습니다.");
        },
        complete: function () {
            $("#btnSavePc").prop("disabled", false);
        }
    });
}

// ===== 목록 =====

// API에서 PC 목록 가져오기
function loadPcList() {
    $.ajax({
        url: "/api/v1/pcs",
        type: "GET",
        success: function (pcList) {
            renderPcList(pcList);
        },
        error: function (xhr) {
            // 목록은 공개라서 보통 401이 안 나지만, 만료된 로그인 쿠키가 남아 있으면 401이 날 수 있다
            if (xhr.status === 401) {
                alert("로그인이 만료되었습니다. 다시 로그인해 주세요.");
                // 확인(또는 Enter)을 누르면 로그인 창으로 이동
                location.href = "/html/ss/login.html";
                return;
            }
            alert("PC 목록을 불러오지 못했습니다. (" + xhr.status + ")");
        }
    });
}

// 상태 -> 표에 보일 글자
const PC_STATUS_TEXT = { SALE: "판매중", RESERVED: "예약중", SOLD_OUT: "판매완료" };

// 받아온 목록으로 표 채우기
function renderPcList(pcList) {
    const $tbody = $("#pcList");
    $tbody.empty();   // 기존 줄 비우기

    if (pcList.length === 0) {
        // 관리자는 관리 칸까지 5칸, 손님은 4칸
        $tbody.append('<tr><td colspan="' + (isAdmin ? 5 : 4) + '">등록된 PC가 없습니다.</td></tr>');
        return;
    }

    pcList.forEach(function (pc) {
        const $row = $("<tr>");

        $row.append($("<td>").text(pc.name));
        $row.append($("<td>").text(pc.specs));
        $row.append($("<td>").text(pc.price.toLocaleString("ko-KR") + "원"));
        $row.append($("<td>").text(PC_STATUS_TEXT[pc.status] || pc.status));

        // 관리 칸: 관리자만 수정/삭제 버튼 (PC 정보를 버튼에 담아둔다)
        if (isAdmin) {
            const $editBtn = $('<button type="button" class="pc-edit-btn">수정</button>')
                .data("pc", pc);
            const $deleteBtn = $('<button type="button" class="pc-delete-btn">삭제</button>')
                .data("pc", pc);
            $row.append($("<td>").append($editBtn, " ", $deleteBtn));
        }

        if (pc.status === "SOLD_OUT") {
            $row.addClass("sold-out");
        } else if (pc.status === "RESERVED") {
            $row.addClass("reserved");
        }

        $tbody.append($row);
    });
}

// PC 삭제 (관리자만). 되돌릴 수 없으니 한 번 더 묻는다.
function deletePc($btn) {
    const pc = $btn.data("pc");

    // 판매중·예약중은 부품이 아직 PC 안에 있으니 재고가 돌아온다 (서버 CompletePcService.deletePc와 같은 기준)
    const stockNote = (pc.status !== "SOLD_OUT")
        ? "\n\n" + PC_STATUS_TEXT[pc.status] + "인 PC라서, 이 PC에 들어간 부품 재고가 다시 돌아와요."
        : "\n\n판매완료된 PC라서 부품 재고는 돌아오지 않아요. (기록만 지워져요)";

    if (!confirm("[" + pc.name + "]\n정말 삭제할까요? 삭제하면 되돌릴 수 없습니다." + stockNote)) {
        return;
    }

    $btn.prop("disabled", true);

    $.ajax({
        url: "/api/v1/pcs/" + pc.pcId,
        type: "DELETE",
        success: function () {
            // 수정 중이던 PC를 지웠으면 폼도 닫는다
            if (editingPcId === pc.pcId) {
                resetPcForm();
            }
            optionsLoaded = false;   // 재고가 돌아왔을 수 있으니 다음에 새로 불러온다
            loadPcList();
        },
        error: function (xhr) {
            handleAdminError(xhr, "삭제에 실패했습니다.");
        },
        complete: function () {
            $btn.prop("disabled", false);
        }
    });
}

// 관리자 작업 실패 공통 처리 (적어둔 내용은 임시저장으로 지킨다)
function handleAdminError(xhr, defaultMsg) {
    saveDraft();
    if (xhr.status === 401) {
        alert("로그인이 만료되었습니다.\n적어둔 내용은 임시저장돼 있어요. 다시 로그인하고 오면 그대로 있어요.");
        location.href = "/html/ss/login.html";
    } else if (xhr.status === 403) {
        alert("관리자만 할 수 있습니다.");
    } else if (xhr.responseJSON && xhr.responseJSON.message) {
        alert(defaultMsg + "\n\n" + xhr.responseJSON.message);
    } else {
        alert(defaultMsg + " (" + xhr.status + ")");
    }
}
