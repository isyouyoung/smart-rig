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

// ===== 램 여러 줄 =====
// 램은 제조사·용량이 섞인 경우가 많아서 줄을 최대 4줄까지 늘릴 수 있다.
// 줄마다 key가 다르다: 첫 줄 "RAM", 늘린 줄 "RAM2", "RAM3", "RAM4" (type은 전부 "RAM")
// 같은 램을 2개 쓸 땐 수량 2로 해도 되고 줄 2개를 써도 된다 (서버가 같은 부품은 합쳐서 처리함)
const MAX_RAM_ROWS = 4;    // 램 줄은 최대 4줄
const MAX_RAM_TOTAL = 4;   // 램은 수량까지 합쳐서 최대 4개 (보드 슬롯이 보통 2개나 4개)
const RAM_EXTRA_KEYS = ["RAM2", "RAM3", "RAM4"];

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

// 줄마다 고른 부품: key -> { modelId, qty }
// (key는 보통 type과 같고, 램을 늘린 줄만 "RAM2"처럼 다르다)
let picks = {};

// 수정 화면: 이 PC에 들어간 부품의 지금 판매 시세 합계 (부품 없이 등록한 PC면 null)
let editPartsTotal = null;

// 수정 화면: 서버에서 받은 부품 줄 (dealPrice는 화면에서 고치면 여기에 바로 반영)
let editParts = [];

// 스펙 칸을 직접 고쳤으면 true -> 더 이상 자동으로 덮어쓰지 않는다
let specsEdited = false;

// 이름 칸을 직접 고쳤으면 true -> 더 이상 자동으로 덮어쓰지 않는다 (칸을 비우면 다시 자동)
let nameEdited = false;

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
    // pc-edit-btn은 버튼 모양용 클래스라 여러 버튼이 같이 쓴다 -> 동작은 버튼마다 따로 있는 클래스로 연결
    $("#pcList").on("click", ".pc-copy-btn", function () {
        copyPc($(this));
    });
    $("#pcList").on("click", ".pc-modify-btn", function () {
        startEditPc($(this).data("pc"));
    });
    $("#pcList").on("click", ".pc-delete-btn", function () {
        deletePc($(this));
    });
    // 상태별로 골라 보기
    $("#pcFilter").on("click", ".pc-filter-btn", function () {
        pcFilter = $(this).data("filter");
        renderPcList(allPcs);
    });

    // 메모: 이름 아래 메모(또는 [+ 메모])를 누르면 창이 뜬다
    // 바깥을 눌러도 안 닫힌다 (길게 적다가 실수로 날리지 않게)
    $("#pcList").on("click", ".pc-memo-btn", function () {
        openMemoModal($(this).data("pc"));
    });
    $("#btnSaveMemo").on("click", saveMemo);
    $("#btnCancelMemo").on("click", closeMemoModal);

    $("#pcList").on("click", ".pc-status-btn", function () {
        quickChangeStatus($(this));
    });
    $("#pcList").on("click", ".pc-post-btn", function () {
        openSalePost($(this).data("pc"));
    });

    // 판매글 창: 복사, 닫기, 바깥 누르면 닫기, Esc로 닫기
    $("#btnCopyPost").on("click", copySalePost);

    // 상급 게임용 / 중저사양 게임용 / 사무용 직접 바꾸기 -> 본문 다시 만들기 (창에서 고친 내용은 덮어써진다)
    $('input[name="postMode"]').on("change", function () {
        if (!postPc || !postParts) return;
        $("#postModeNotice").text("");
        $("#postBody").val(buildSalePost(postPc, postParts, $(this).val()));
    });
    $("#btnCopyTitle").on("click", function () {
        copyText($("#postTitle").val(), "제목을 복사했어요.");
    });
    $("#btnClosePost").on("click", closeSalePost);
    $("#postModal").on("click", function (event) {
        if (event.target === this) closeSalePost();
    });
    $(document).on("keydown", function (event) {
        if (event.key === "Escape" && $("#postModal").is(":visible")) closeSalePost();
        if (event.key === "Escape" && $("#soldModal").is(":visible")) closeSoldModal();
        if (event.key === "Escape" && $("#memoModal").is(":visible")) closeMemoModal();
    });

    // 판매완료 창: 금액 입력, 확인(Enter), 취소, 바깥 누르면 닫기
    $("#soldPrice").on("input", updateSoldNotice).on("keydown", function (event) {
        if (event.key === "Enter") confirmSold();
    });
    $("#btnConfirmSold").on("click", confirmSold);
    $("#btnCancelSold").on("click", closeSoldModal);
    $("#soldModal").on("click", function (event) {
        if (event.target === this) closeSoldModal();
    });

    // 부품 줄: 이름 고르기, 수량, 지우기, 판매 시세 바로 입력
    $("#partRows").on("input change", ".pc-part-input", function () {
        pickByName($(this).closest("tr"));
    });
    $("#partRows").on("input change", ".pc-part-qty", function () {
        const $tr = $(this).closest("tr");
        const key = $tr.data("key");
        const qty = parseInt($(this).val(), 10);
        picks[key].qty = (Number.isInteger(qty) && qty >= 1) ? qty : 1;

        // 램은 수량까지 합쳐서 4개를 넘지 못하게 (넘으면 이 줄 수량을 남은 만큼으로 줄인다)
        if ($tr.data("type") === "RAM" && picks[key].modelId && ramTotal() > MAX_RAM_TOTAL) {
            const others = ramTotal() - picks[key].qty;
            picks[key].qty = Math.max(1, MAX_RAM_TOTAL - others);
            $(this).val(picks[key].qty);
            alert("램은 수량까지 합쳐서 최대 " + MAX_RAM_TOTAL + "개까지 넣을 수 있어요.");
        }

        refreshRow($tr);
        afterPartsChanged();
    });
    $("#partRows").on("click", ".pc-row-clear", function () {
        const $tr = $(this).closest("tr");

        // 늘린 램 줄은 비우는 대신 줄을 아예 없앤다
        if ($tr.hasClass("pc-ram-extra")) {
            delete picks[$tr.data("key")];
            $tr.remove();
            relabelRamRows();
            afterPartsChanged();
            return;
        }

        $tr.find(".pc-part-input").val("");
        $tr.find(".pc-part-qty").val(1);
        picks[$tr.data("key")] = { modelId: null, qty: 1 };
        refreshRow($tr);
        afterPartsChanged();
    });

    // + 램 추가 버튼: 램 줄 하나 늘리기 (최대 4줄)
    $("#partRows").on("click", ".pc-add-ram", function () {
        if ($('#partRows tr[data-type="RAM"]').length >= MAX_RAM_ROWS) {
            alert("램 줄은 최대 " + MAX_RAM_ROWS + "줄까지예요.");
            return;
        }
        if (ramTotal() >= MAX_RAM_TOTAL) {
            alert("램이 이미 " + MAX_RAM_TOTAL + "개예요. (수량까지 합쳐서 최대 " + MAX_RAM_TOTAL + "개)");
            return;
        }
        const $tr = addRamRow();
        if ($tr) $tr.find(".pc-part-input").focus();
        saveDraft();
    });
    $("#partRows").on("click", ".pc-sell-save", function () {
        saveSellPrice($(this).closest("tr"));
    });
    $("#partRows").on("keydown", ".pc-sell-input", function (event) {
        if (event.key === "Enter") saveSellPrice($(this).closest("tr"));
    });

    // 수정 화면: 이번 판매가 입력 (Enter나 다른 칸을 누르면 적용)
    $("#editPartRows").on("change", ".pc-deal-input", function () {
        applyDealInput($(this));
    });
    $("#editPartRows").on("keydown", ".pc-deal-input", function (event) {
        if (event.key === "Enter") $(this).blur();
    });
    $("#editPartRows").on("focus", ".pc-deal-input", function () {
        $(this).select();   // 누르면 전체 선택 -> 바로 "-3000" 치기 편하게
    });
    $("#editPartRows").on("click", ".pc-deal-reset", function () {
        const $tr = $(this).closest("tr");
        editParts[$tr.data("idx")].dealPrice = null;
        refreshDealRow($tr);
        updateEditTotals();
    });

    // 수정 화면: 이번 판매가 합계를 판매가 칸에 넣기
    $("#btnUseDealTotal").on("click", function () {
        if (editPartsTotal == null) return;
        $("#pcPrice").val(editPartsTotal);
        updatePriceDiff();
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

    // 이름: 직접 고치면 자동 작성을 멈추고, 버튼으로 다시 자동 작성
    $("#pcName").on("input", function () {
        nameEdited = $(this).val().trim() !== "";
        saveDraft();
    });
    $("#btnAutoName").on("click", function () {
        const name = buildName();
        if (name === "") {
            alert("CPU를 먼저 골라 주세요.");
            return;
        }
        nameEdited = false;
        $("#pcName").val(name);
        saveDraft();
    });

    $("#pcStatus").on("input change", saveDraft);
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
    $("#partSection, #btnAutoSpecs, #btnAutoName").show();
    $("#editPartNotice, #editPartInfo").hide();
    $("#pcForm").show();

    // 부품 목록을 처음 열 때 한 번 불러온다 (판매 시세, 재고 포함)
    loadPartOptions(function () {
        restoreDraft();
        refreshAllRows();
        afterPartsChanged();
        $("#pcName").focus();
    });
}

// ===== PC 복사해서 등록 =====
// 이 PC의 부품 구성을 등록 폼에 그대로 채운다. 저장은 안 하고, 바꿀 부품만 고쳐서 직접 [저장]을 누른다.
// - 이름·스펙은 부품을 보고 자동으로 다시 쓴다
// - 판매가는 비워 둔다 (시세가 바뀌었을 수 있으니까. 추천 판매가를 보고 정한다)
function copyPc($btn) {
    const pc = $btn.data("pc");

    // 등록하다 만 내용이 있으면 덮어써도 되는지 먼저 묻는다
    let hasDraft = false;
    try { hasDraft = localStorage.getItem(DRAFT_KEY) !== null; } catch (e) { /* 무시 */ }
    if (hasDraft && !confirm("등록하다 만 내용이 있어요.\n지우고 [" + pc.name + "] 구성을 불러올까요?")) return;

    $btn.prop("disabled", true);
    $.ajax({
        url: "/api/v1/pcs/" + pc.pcId + "/parts",
        type: "GET",
        dataType: "JSON",
        success: function (parts) {
            if (parts.length === 0) {
                alert("부품 구성 없이 등록된 PC라 복사할 수 없어요.");
                return;
            }
            optionsLoaded = false;   // 재고를 지금 값으로 다시 받는다
            loadPartOptions(function () {
                clearDraft();
                resetPcForm();
                $("#pcFormTitle").text("PC 등록 (복사)");
                $("#partSection, #btnAutoSpecs, #btnAutoName").show();
                $("#editPartNotice, #editPartInfo").hide();
                $("#pcForm").show();
                fillCopiedParts(pc, parts);
                $("#pcForm")[0].scrollIntoView({ block: "start" });
            });
        },
        error: function (xhr) {
            handleAdminError(xhr, "부품 구성을 불러오지 못했습니다.");
        },
        complete: function () {
            $btn.prop("disabled", false);
        }
    });
}

// 복사한 부품을 줄마다 채우고, 재고가 모자라거나 못 찾은 부품을 안내한다
function fillCopiedParts(pc, parts) {
    const lacking = [];
    const skipped = [];

    parts.forEach(function (p) {
        // 부품 이름은 DB에서 겹칠 수 없어서(UNIQUE) 이름으로 찾으면 정확하다
        const o = (optionsByType[p.itemType] || []).find(function (x) { return x.modelName === p.modelName; });

        let $tr = $('#partRows tr[data-key="' + p.itemType + '"]');
        // 램이 여러 종류면 두 번째부터는 줄을 늘려서 넣는다
        if (o && $tr.length && picks[p.itemType].modelId) {
            $tr = (p.itemType === "RAM") ? addRamRow() : null;
        }
        if (!o || !$tr || !$tr.length) {
            skipped.push(p.modelName);
            return;
        }

        picks[$tr.data("key")] = { modelId: o.modelId, qty: p.quantity };
        $tr.find(".pc-part-input").val(o.modelName);
        $tr.find(".pc-part-qty").val(p.quantity);
        if (o.stock < p.quantity) lacking.push(o.modelName + " (재고 " + o.stock + "개, 필요 " + p.quantity + "개)");
    });

    refreshAllRows();
    afterPartsChanged();   // 이름·스펙·추천 판매가·임시저장까지 한 번에

    $("#pcDraftNotice").text("[" + pc.name + "] 구성을 불러왔어요. 바꿀 부품만 고치고 판매가를 적어 주세요."
        + (lacking.length > 0 ? " 재고가 모자라서 바꿔야 해요: " + lacking.join(", ") + "." : "")
        + (skipped.length > 0 ? " 못 불러온 부품: " + skipped.join(", ") + "." : "")).show();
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
    $("#editPartInfo").hide();
    editPartsTotal = null;
    editParts = [];
    specsEdited = false;
    nameEdited = false;
    // 늘린 램 줄은 없애고 기본 12줄로 되돌린다
    removeExtraRamRows();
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
    $("#partSection, #btnAutoSpecs, #btnAutoName").hide();
    $("#editPartNotice").show();
    $("#pcDraftNotice").hide();
    $("#priceDiff").text("");
    $("#pcName").val(pc.name);
    $("#pcSpecs").val(pc.specs);
    $("#pcPrice").val(pc.price);
    $("#pcStatus").val(pc.status);
    $("#pcForm").show();
    $("#pcName").focus();

    loadEditParts(pc.pcId);
}

// 수정 화면: 이 PC에 들어간 부품, 지금 판매 시세(시세 관리 값), 이번 판매가를 보여준다
// - 판매 시세: 시세 관리 값 그대로 (여기서 못 고침)
// - 이번 판매가: 이 PC를 팔 때만 쓰는 가격 (줄 전체 금액). 비워두면 시세 그대로
//   "13000"처럼 금액을 쳐도 되고, "-3000" / "+3000"처럼 쳐면 시세에서 빼고 더한다
// PC 판매가(아래 판매가 칸)는 따로 직접 정한다. [합계 넣기]로 이번 판매가 합계를 넣을 수 있다.
function loadEditParts(pcId) {
    editPartsTotal = null;
    editParts = [];
    $("#editPartRows").html('<tr><td colspan="4" class="pc-muted">불러오는 중...</td></tr>');
    $("#editPartTotal, #editDealTotal").text("-");
    $("#editPartMissing").text("");
    $("#editPartInfo").show();

    $.ajax({
        url: "/api/v1/pcs/" + pcId + "/parts",
        type: "GET",
        dataType: "JSON",
        success: function (parts) {
            // 응답이 오기 전에 다른 PC를 눌렀으면 무시 (늦게 온 응답이 덮어쓰지 않게)
            if (editingPcId !== pcId) return;
            renderEditParts(parts);
        },
        error: function (xhr) {
            if (editingPcId !== pcId) return;
            $("#editPartRows").html('<tr><td colspan="4" class="pc-muted">부품 구성을 불러오지 못했어요. (' + xhr.status + ')</td></tr>');
            if (xhr.status === 401) handleAdminError(xhr, "");
        }
    });
}

function renderEditParts(parts) {
    const $tbody = $("#editPartRows").empty();
    editParts = parts;

    if (parts.length === 0) {
        // 부품 고르기 기능 전에 등록한 PC (이름·스펙·가격만 있음)
        $tbody.append('<tr><td colspan="4" class="pc-muted">부품 구성 없이 등록된 PC예요.</td></tr>');
        updateEditTotals();
        return;
    }

    const labelByType = {};
    PART_TYPES.forEach(function (p) { labelByType[p.type] = p.label; });

    parts.forEach(function (p, i) {
        const $tr = $("<tr>").attr("data-idx", i);
        $tr.append($('<td class="pc-part-type">').text(labelByType[p.itemType] || p.itemType || "-"));
        // 수량이 2개 이상일 때만 이름 옆에 ×2
        $tr.append($("<td>").text(p.modelName + (p.quantity > 1 ? " ×" + p.quantity : "")));

        if (p.sellPrice == null) {
            $tr.append($('<td class="num pc-muted">').text("시세 없음"));
        } else {
            // 2개 이상이면 "16,000원 (8,000원 ×2)", 1개면 금액만
            const text = p.subtotal.toLocaleString("ko-KR") + "원"
                + (p.quantity > 1 ? " (" + p.sellPrice.toLocaleString("ko-KR") + "원 ×" + p.quantity + ")" : "");
            $tr.append($('<td class="num">').text(text));
        }

        // 이번 판매가: 입력칸 + 시세와 차이 + [시세로]
        $tr.append($('<td>').append($('<div class="pc-deal">')
            .append($('<input type="text" class="pc-deal-input" inputmode="numeric" autocomplete="off">')
                .attr("placeholder", p.sellPrice == null ? "금액 입력" : "-3000 / +3000"))
            .append($('<span class="pc-deal-diff">'))
            .append($('<button type="button" class="pc-mini-btn pc-deal-reset" title="시세 그대로로 되돌리기">시세로</button>'))));

        $tbody.append($tr);
        refreshDealRow($tr);
    });

    updateEditTotals();
}

// 이번 판매가 줄 하나 다시 그리기 (입력칸 값, 시세와 차이, [시세로] 버튼)
function refreshDealRow($tr) {
    const p = editParts[$tr.data("idx")];
    const effective = dealOf(p);
    $tr.find(".pc-deal-input").val(effective == null ? "" : effective.toLocaleString("ko-KR"));

    const $diff = $tr.find(".pc-deal-diff").removeClass("down up").text("");
    const changed = p.dealPrice != null;
    $tr.toggleClass("pc-deal-changed", changed);
    $tr.find(".pc-deal-reset").toggle(changed);

    if (changed && p.subtotal != null) {
        const d = p.dealPrice - p.subtotal;
        if (d !== 0) {
            $diff.addClass(d < 0 ? "down" : "up")
                .text((d > 0 ? "+" : "") + d.toLocaleString("ko-KR"));
        }
    }
}

// 이 줄을 이번에 얼마로 치는지: 이번 판매가가 있으면 그 값, 없으면 시세 소계 (둘 다 없으면 null)
function dealOf(p) {
    return (p.dealPrice != null) ? p.dealPrice : p.subtotal;
}

// 입력칸 값 해석해서 이번 판매가 정하기
//   ""          -> 시세 그대로 (null)
//   "13000"     -> 13,000원
//   "-3000"     -> 시세 소계 - 3,000원
//   "+3000"     -> 시세 소계 + 3,000원
function applyDealInput($input) {
    const $tr = $input.closest("tr");
    const p = editParts[$tr.data("idx")];
    const text = $input.val().replace(/[,\s원]/g, "");

    let value;
    if (text === "") {
        value = null;
    } else if (/^[+-]\d+$/.test(text)) {
        if (p.subtotal == null) {
            alert("판매 시세가 없는 부품이라 +/-로는 못 바꿔요. 금액을 그대로 입력해 주세요.");
            refreshDealRow($tr);
            return;
        }
        value = p.subtotal + Number(text);
    } else if (/^\d+$/.test(text)) {
        value = Number(text);
    } else {
        alert("금액(예: 13000)이나 -3000 / +3000 처럼 입력해 주세요.");
        refreshDealRow($tr);
        return;
    }

    if (value != null && value < 0) {
        alert("이번 판매가는 0원보다 작을 수 없어요.");
        refreshDealRow($tr);
        return;
    }

    // 시세랑 똑같은 금액이면 "시세 그대로"로 본다
    p.dealPrice = (value != null && value === p.subtotal) ? null : value;
    refreshDealRow($tr);
    updateEditTotals();
}

// 수정 화면 합계: 판매 시세 합계, 이번 판매가 합계
function updateEditTotals() {
    if (editParts.length === 0) {
        editPartsTotal = null;
        $("#editPartTotal, #editDealTotal").text("-");
        $("#editPartMissing").text("");
        updatePriceDiff();
        return;
    }

    let sellTotal = 0;
    let dealTotal = 0;
    let missing = 0;
    editParts.forEach(function (p) {
        if (p.subtotal != null) sellTotal += p.subtotal;
        const d = dealOf(p);
        if (d == null) missing++; else dealTotal += d;
    });

    editPartsTotal = dealTotal;   // 판매가 차이는 이번 판매가 합계 기준
    $("#editPartTotal").text(sellTotal.toLocaleString("ko-KR") + "원");
    $("#editDealTotal").text(dealTotal.toLocaleString("ko-KR") + "원");
    $("#editPartMissing").text(missing > 0 ? "가격이 없는 부품 " + missing + "개는 빠졌어요 (시세 관리나 이번 판매가에 넣을 수 있어요)" : "");
    updatePriceDiff();
}

// ===== 부품 고르기 =====

// 12줄 만들기 (종류마다 검색용 datalist 하나씩)
function buildPartRows() {
    const $tbody = $("#partRows").empty();

    // 램 4개 초과 안내 칸 (호환 안내 바로 아래, 한 번만 만든다)
    if ($("#ramOverNotice").length === 0) {
        $("#compatHint").after('<p id="ramOverNotice" class="pc-ram-over"></p>');
    }

    PART_TYPES.forEach(function (p) {
        picks[p.type] = { modelId: null, qty: 1 };

        const $tr = makePartRow(p.type, p.type, p.label);
        // datalist(검색 목록)는 종류마다 하나만 만든다. 늘린 램 줄도 같은 목록을 같이 쓴다.
        $tr.find(".pc-part-input").after($("<datalist>").attr("id", "dl-" + p.type));

        // 첫 램 줄에는 [+ 램 추가] 버튼
        if (p.type === "RAM") {
            $tr.find(".pc-part-type").append($("<br>"),
                $('<button type="button" class="pc-mini-btn pc-add-ram" title="램 줄 늘리기 (최대 4줄)">+ 램 추가</button>'));
        }

        $tbody.append($tr);
    });
}

// 부품 한 줄 만들기 (type: 부품 종류, key: 줄 이름, label: 왼쪽에 보일 글자)
function makePartRow(type, key, label) {
    const $tr = $("<tr>").attr("data-type", type).attr("data-key", key);

    $tr.append($('<td class="pc-part-type">').append($('<span class="pc-part-label">').text(label)));
    $tr.append($("<td>")
        .append($('<input type="text" class="pc-part-input" autocomplete="off">')
            .attr("list", "dl-" + type)
            .attr("placeholder", label + " 이름 입력 (없으면 비움)"))
        .append($('<div class="pc-unknown">'))
        .append($('<div class="pc-compat-warn">')));
    $tr.append($("<td>").append($('<input type="number" class="pc-part-qty" min="1" value="1">')));
    $tr.append($('<td class="num pc-stock">'));
    $tr.append($('<td class="num pc-sell">'));
    $tr.append($('<td class="num pc-sub">'));
    $tr.append($("<td>").append($('<button type="button" class="pc-row-clear" title="이 줄 비우기">✕</button>')));
    return $tr;
}

// 램 줄 하나 늘리기. 비어 있는 key(RAM2~RAM4)를 골라서 마지막 램 줄 바로 아래에 넣는다.
// key를 직접 넘기면(임시저장 불러올 때) 그 key로 만든다.
function addRamRow(key) {
    const used = $('#partRows tr[data-type="RAM"]').map(function () { return $(this).data("key"); }).get();
    key = key || RAM_EXTRA_KEYS.find(function (k) { return used.indexOf(k) === -1; });
    if (!key || used.indexOf(key) !== -1) return null;

    picks[key] = { modelId: null, qty: 1 };
    const $tr = makePartRow("RAM", key, "램").addClass("pc-ram-extra");
    $tr.find(".pc-row-clear").attr("title", "이 램 줄 없애기");
    $('#partRows tr[data-type="RAM"]').last().after($tr);

    relabelRamRows();
    refreshRow($tr);
    return $tr;
}

// 늘린 램 줄 전부 없애기
function removeExtraRamRows() {
    $("#partRows tr.pc-ram-extra").each(function () {
        delete picks[$(this).data("key")];
    }).remove();
    relabelRamRows();
}

// 램 줄 이름 다시 붙이기: 1줄이면 "램", 여러 줄이면 "램 1", "램 2"...
// 4줄이 되면 [+ 램 추가] 버튼은 숨긴다
function relabelRamRows() {
    const $rows = $('#partRows tr[data-type="RAM"]');
    $rows.each(function (i) {
        const label = ($rows.length > 1) ? "램 " + (i + 1) : "램";
        $(this).find(".pc-part-label").text(label);
        $(this).find(".pc-part-input").attr("placeholder", label + " 이름 입력 (없으면 비움)");
    });
    $(".pc-add-ram").toggle($rows.length < MAX_RAM_ROWS);
}

// 고른 램 개수 합계 (수량까지 합침, 고른 줄만)
function ramTotal() {
    let total = 0;
    $('#partRows tr[data-type="RAM"]').each(function () {
        const pick = picks[$(this).data("key")];
        if (pick && pick.modelId) total += pick.qty;
    });
    return total;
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
    picks[$tr.data("key")].modelId = found ? found.modelId : null;
    refreshRow($tr);
    afterPartsChanged();
}

// 한 줄 다시 그리기: 재고, 판매 시세(없으면 바로 입력칸), 소계
function refreshRow($tr) {
    const type = $tr.data("type");
    const pick = picks[$tr.data("key")];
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
    const pick = picks[$tr.data("key")];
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
            // 같은 램을 줄 2개에 골랐을 수도 있으니 전부 다시 그린다
            refreshAllRows();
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

// 고른 부품 목록 [{ type, label, option, qty }] (화면 줄 순서대로, 램 여러 줄 포함)
function selectedParts() {
    const result = [];
    $("#partRows tr").each(function () {
        const pick = picks[$(this).data("key")];
        if (pick && pick.modelId && optionsById[pick.modelId]) {
            result.push({
                type: $(this).data("type"),
                label: $(this).find(".pc-part-label").text(),
                option: optionsById[pick.modelId],
                qty: pick.qty
            });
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

// 이름 자동 작성: "4세대 Celeron G1840 사무용 컴퓨터"
// - 세대: MODEL.generation 값 (비어 있거나 숫자가 아니면 세대는 뺀다)
// - 사무용/게임용: 판매글과 같은 기준(pcTier). 상급·중저사양은 둘 다 "게임용"
// - CPU를 안 골랐으면 빈칸
function buildName() {
    const cpu = pickedOption("CPU");
    if (!cpu) return "";

    // pcTier는 판매글에서 쓰는 부품 모양을 받으니까 그 모양으로 바꿔서 넘긴다
    const parts = selectedParts().map(function (s) {
        return {
            itemType: s.type,
            modelName: s.option.modelName,
            manufacturer: s.option.manufacturer,
            generation: s.option.generation,
            quantity: s.qty
        };
    });

    const gen = /^\d{1,2}$/.test(cpu.generation || "") ? cpu.generation + "세대 " : "";
    const use = pcTier(parts) === "office" ? "사무용" : "게임용";
    return gen + cpu.modelName + " " + use + " 컴퓨터";
}

// 스펙 자동 작성: "Celeron G1840 / ECS H81H3-M4 / 외산 DDR3 4GB ... ×2 / ..."
// 램이 여러 줄이면 한 칸으로 묶는다: "삼성 DDR4 8GB ... + 하이닉스 DDR4 8GB ... (램 총 16GB)"
function buildSpecs() {
    const parts = selectedParts();
    const rams = parts.filter(function (s) { return s.type === "RAM"; });
    const items = [];
    let ramDone = false;

    parts.forEach(function (s) {
        if (s.type !== "RAM" || rams.length === 1) {
            items.push(s.option.modelName + (s.qty > 1 ? " ×" + s.qty : ""));
            return;
        }
        if (ramDone) return;   // 램 여러 줄은 첫 램 자리에 한 번만 넣는다
        ramDone = true;

        // 같은 램을 줄 2개에 골랐으면 수량을 합친다
        const qtyById = {};
        const order = [];
        rams.forEach(function (r) {
            if (!(r.option.modelId in qtyById)) order.push(r.option);
            qtyById[r.option.modelId] = (qtyById[r.option.modelId] || 0) + r.qty;
        });

        // 이름에서 용량(예: 8GB)을 읽어서 총 용량 계산. 하나라도 못 읽으면 총 용량은 안 붙인다
        let totalGb = 0;
        let allKnown = true;
        const text = order.map(function (o) {
            const q = qtyById[o.modelId];
            const m = o.modelName.match(/(\d+)\s*GB/i);
            if (m) totalGb += Number(m[1]) * q; else allKnown = false;
            return o.modelName + (q > 1 ? " ×" + q : "");
        }).join(" + ");

        items.push(text + (allKnown ? " (램 총 " + totalGb + "GB)" : ""));
    });

    return items.join(" / ");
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

// 부품이 바뀔 때마다: 호환 목록, 합계, 이름·스펙(직접 안 고쳤으면), 판매가 차이, 임시저장
function afterPartsChanged() {
    updateCompat();
    const r = recommendTotal();
    $("#recommendTotal").text(r.total.toLocaleString("ko-KR") + "원");
    $("#recommendNotice").text(r.missing > 0 ? "판매 시세가 없는 부품 " + r.missing + "개는 빠졌어요" : "");

    // 램이 4개를 넘으면 표 아래에 빨간 안내 (저장할 때 막힌다)
    const ram = ramTotal();
    $("#ramOverNotice").text(ram > MAX_RAM_TOTAL
        ? "램이 " + ram + "개예요. 수량까지 합쳐서 최대 " + MAX_RAM_TOTAL + "개까지 넣을 수 있어요." : "");

    if (!nameEdited) {
        $("#pcName").val(buildName());
    }
    if (!specsEdited) {
        $("#pcSpecs").val(buildSpecs());
    }
    updatePriceDiff();
    saveDraft();
}

// 판매가가 추천가보다 얼마나 높은지/낮은지
// (수정할 때는 이번 판매가 합계와 비교한다)
function updatePriceDiff() {
    const isEdit = editingPcId !== null;
    const base = isEdit ? editPartsTotal : recommendTotal().total;
    const text = $("#pcPrice").val();
    if (text === "" || !base) {
        $("#priceDiff").text("");
        return;
    }
    const diff = Number(text) - base;
    const sign = diff > 0 ? "+" : "";
    $("#priceDiff").text((isEdit ? "이번 판매가 합계보다 " : "추천가보다 ")
        + sign + diff.toLocaleString("ko-KR") + "원");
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
            nameEdited: nameEdited,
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
        // 이 기능이 생기기 전 임시저장에는 nameEdited가 없다 -> 적어둔 이름이 있으면 직접 쓴 것으로 본다
        nameEdited = (d.nameEdited === undefined) ? !!d.name : d.nameEdited;
        $("#pcPrice").val(d.price || "");
        $("#pcStatus").val(d.status || "SALE");

        // 늘려둔 램 줄이 있었으면 먼저 줄부터 다시 만든다
        removeExtraRamRows();
        RAM_EXTRA_KEYS.forEach(function (k) {
            if (d.picks && d.picks[k]) addRamRow(k);
        });

        let count = 0;
        $("#partRows tr").each(function () {
            const $tr = $(this);
            const key = $tr.data("key");
            const saved = d.picks && d.picks[key];
            const o = saved && saved.modelId ? optionsById[saved.modelId] : null;
            picks[key] = { modelId: o ? o.modelId : null, qty: (saved && saved.qty) || 1 };
            $tr.find(".pc-part-input").val(o ? o.modelName : "");
            $tr.find(".pc-part-qty").val(picks[key].qty);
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

    // 램은 수량까지 합쳐서 4개까지
    if (!isEdit && ramTotal() > MAX_RAM_TOTAL) {
        alert("램이 " + ramTotal() + "개예요. 수량까지 합쳐서 최대 " + MAX_RAM_TOTAL + "개까지 넣을 수 있어요.");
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
    } else if (editParts.length > 0) {
        // 수정: 부품 줄마다 이번 판매가 (null = 시세 그대로)
        body.partPrices = editParts.map(function (p) {
            return { pcPartId: p.pcPartId, dealPrice: p.dealPrice };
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
                // 다른 상태만 보고 있었으면 전체로 돌린다 (방금 등록한 PC가 안 보이면 헷갈리니까)
                if (pcFilter !== body.status) pcFilter = "ALL";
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

// 목록에서 바로 바꿀 수 있는 상태 (지금 상태 -> 보여줄 버튼)
// 판매완료는 일부러 비워 뒀다. 되돌리면 계좌에서 환불 출금이 되니까 [수정]에 들어가서만 바꾼다.
const QUICK_STATUS = {
    SALE: ["RESERVED", "SOLD_OUT"],
    RESERVED: ["SALE", "SOLD_OUT"],
    SOLD_OUT: []
};

// ===== 상태별로 골라 보기 =====
// 서버에서 받은 전체 목록은 allPcs에 두고, 화면에서만 거른다 (버튼을 눌러도 서버에 다시 안 물어봄)
let allPcs = [];
let pcFilter = "ALL";   // "ALL" 또는 PcStatus 값(SALE, RESERVED, SOLD_OUT)

// 표 위 버튼 그리기: 전체 5 / 판매중 3 / 예약중 1 / 판매완료 1
// 판매완료는 손님에게 목록 자체가 안 오니까 버튼도 관리자에게만 보여준다
function renderPcFilter() {
    const $box = $("#pcFilter").empty();
    const filters = ["ALL", "SALE", "RESERVED"].concat(isAdmin ? ["SOLD_OUT"] : []);

    filters.forEach(function (f) {
        const count = (f === "ALL") ? allPcs.length
            : allPcs.filter(function (pc) { return pc.status === f; }).length;
        $box.append($('<button type="button" class="pc-filter-btn">')
            .toggleClass("active", f === pcFilter)
            .attr("aria-pressed", f === pcFilter)
            .text((f === "ALL" ? "전체" : PC_STATUS_TEXT[f]) + " " + count)
            .data("filter", f));
    });
}

// 받아온 목록으로 버튼(개수)과 표 채우기
function renderPcList(pcList) {
    allPcs = pcList;
    renderPcFilter();

    const shown = (pcFilter === "ALL") ? allPcs
        : allPcs.filter(function (pc) { return pc.status === pcFilter; });

    const $tbody = $("#pcList");
    $tbody.empty();   // 기존 줄 비우기

    if (shown.length === 0) {
        // 관리자는 관리 칸까지 5칸, 손님은 4칸
        const text = (pcFilter === "ALL") ? "등록된 PC가 없습니다." : PC_STATUS_TEXT[pcFilter] + "인 PC가 없습니다.";
        $tbody.append($("<tr>").append($("<td>").attr("colspan", isAdmin ? 5 : 4).text(text)));
        return;
    }

    shown.forEach(function (pc) {
        const $row = $("<tr>");

        const $name = $("<td>").text(pc.name);
        // 이름 아래: 메모 (관리자만. 손님에게는 서버가 메모를 아예 안 보낸다). 누르면 메모 창
        if (isAdmin) {
            $name.append($('<button type="button" class="pc-memo-btn">')
                .toggleClass("pc-memo-empty", !pc.memo)
                .attr("title", pc.memo ? "눌러서 메모 고치기" : "관리자만 보는 메모")
                .text(pc.memo || "+ 메모")
                .data("pc", pc));
        }
        $row.append($name);
        $row.append($("<td>").text(pc.specs));
        $row.append($("<td>").text(pc.price.toLocaleString("ko-KR") + "원"));
        const $status = $("<td>").text(PC_STATUS_TEXT[pc.status] || pc.status);
        // 등록한 지 며칠 (관리자만, 아직 안 팔린 PC만)
        const days = (isAdmin && pc.status !== "SOLD_OUT") ? daysSince(pc.regDt) : null;
        if (days !== null) {
            $status.append($('<div class="pc-days">')
                .toggleClass("pc-days-old", days >= OLD_PC_DAYS)
                .text(days <= 0 ? "오늘 등록" : "등록 " + days + "일 지남"));
        }
        // 판매완료면 판매일 ("2027-01-02T.." -> "2027.01.02 판매")
        if (pc.status === "SOLD_OUT" && pc.soldDt) {
            $status.append($('<div class="pc-days">')
                .text(pc.soldDt.substring(0, 10).replace(/-/g, ".") + " 판매"));
        }
        $row.append($status);

        // 관리 칸: 관리자만 수정/삭제 버튼 (PC 정보를 버튼에 담아둔다)
        if (isAdmin) {
            const $editBtn = $('<button type="button" class="pc-edit-btn pc-modify-btn">수정</button>')
                .data("pc", pc);
            const $deleteBtn = $('<button type="button" class="pc-delete-btn">삭제</button>')
                .data("pc", pc);
            const $postBtn = $('<button type="button" class="pc-edit-btn pc-post-btn">판매글</button>')
                .data("pc", pc);
            const $copyBtn = $('<button type="button" class="pc-edit-btn pc-copy-btn" title="이 구성으로 새 PC 등록하기">복사</button>')
                .data("pc", pc);
            const $manage = $("<td>").append($postBtn, " ", $editBtn, " ", $copyBtn, " ", $deleteBtn);

            // 아랫줄: 상태 바로 바꾸기 (판매완료는 버튼 없음 -> 되돌리려면 [수정]에서)
            const nextList = QUICK_STATUS[pc.status] || [];
            if (nextList.length > 0) {
                const $statusRow = $('<div class="pc-status-row">');
                nextList.forEach(function (next) {
                    $statusRow.append($('<button type="button" class="pc-edit-btn pc-status-btn">')
                        .addClass(next === "SOLD_OUT" ? "pc-status-sold" : "")
                        .text(PC_STATUS_TEXT[next])
                        .data("pc", pc)
                        .data("next", next));
                });
                $manage.append($statusRow);
            }
            $row.append($manage);
        }

        if (pc.status === "SOLD_OUT") {
            $row.addClass("sold-out");
        } else if (pc.status === "RESERVED") {
            $row.addClass("reserved");
        }

        $tbody.append($row);
    });
}

// 목록에서 상태 바로 바꾸기 (관리자만)
// 이름·스펙·가격도 같이 보내야 해서, 누른 순간의 최신 값을 다시 받아서 보낸다.
// (다른 창이나 폰에서 먼저 고쳤을 때 옛날 값으로 덮어쓰지 않게)
function quickChangeStatus($btn) {
    const shown = $btn.data("pc");
    const next = $btn.data("next");
    const $buttons = $btn.closest("td").find("button").prop("disabled", true);
    const unlock = function () { $buttons.prop("disabled", false); };

    $.ajax({
        url: "/api/v1/pcs",
        type: "GET",
        dataType: "JSON",
        success: function (pcList) {
            const pc = pcList.find(function (p) { return p.pcId === shown.pcId; });

            // 그사이 삭제됐거나 상태가 바뀌었으면 멈추고 목록만 새로 그린다
            if (!pc || pc.status !== shown.status) {
                alert("그사이에 이 PC가 바뀌었어요. 목록을 새로 불러올게요.");
                renderPcList(pcList);
                return;
            }

            // 판매완료는 실제 받은 금액을 확인하는 창을 먼저 띄운다 (예약중 <-> 판매중은 바로 바뀜)
            if (next === "SOLD_OUT") {
                unlock();
                openSoldModal(pc);
                return;
            }
            putPcStatus(pc, next, pc.price, unlock);
        },
        error: function (xhr) {
            unlock();
            handleAdminError(xhr, "상태 변경에 실패했습니다.");
        }
    });
}

// 상태(와 가격)만 바꿔서 저장. 수정 API(PUT)를 그대로 쓴다.
// partPrices는 안 보낸다 -> 부품별 이번 판매가는 그대로 남는다.
function putPcStatus(pc, next, price, onFail) {
    $.ajax({
        url: "/api/v1/pcs/" + pc.pcId,
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({ name: pc.name, specs: pc.specs, price: price, status: next }),
        success: function () {
            // 이 PC를 수정 폼에 열어둔 상태면 폼도 맞춘다 (나중에 저장할 때 옛 값으로 안 돌아가게)
            if (editingPcId === pc.pcId) {
                $("#pcStatus").val(next);
                if (price !== pc.price) $("#pcPrice").val(price);
                updatePriceDiff();
            }
            closeSoldModal();
            loadPcList();
        },
        error: function (xhr) {
            onFail();
            handleAdminError(xhr, "상태 변경에 실패했습니다.");
        }
    });
}

// ===== 판매완료 창: 실제 받은 금액 =====
// 깎아줬으면 여기서 금액을 고친다. 이 금액이 PC 판매가로 저장되고, 서버가 같은 금액을 계좌에 입금으로 기록한다.

let soldPc = null;   // 판매완료 창에 띄운 PC

function openSoldModal(pc) {
    soldPc = pc;
    $("#soldPcName").text(pc.name);
    $("#soldPrice").val(pc.price.toLocaleString("ko-KR"));
    $("#btnConfirmSold").prop("disabled", false);
    updateSoldNotice();
    $("#soldModal").css("display", "flex");
    $("#soldPrice").focus().select();
}

function closeSoldModal() {
    soldPc = null;
    $("#soldModal").hide();
}

// 받은 금액 칸 읽기: "65000", "65,000", "-5000"(판매가에서 5천원 깎음). 잘못 적었으면 null
function readSoldPrice() {
    const text = $("#soldPrice").val().replace(/[,\s원]/g, "");
    let value = null;
    if (/^\d+$/.test(text)) value = Number(text);
    else if (/^[+-]\d+$/.test(text)) value = soldPc.price + Number(text);
    return (value !== null && value >= 0 && value <= 2000000000) ? value : null;
}

function updateSoldNotice() {
    const value = readSoldPrice();
    let text;
    if (value === null) {
        text = "금액(예: 65000)이나 -5000처럼 적어 주세요.";
    } else {
        const diff = value - soldPc.price;
        text = "계좌에 " + value.toLocaleString("ko-KR") + "원이 입금으로 기록돼요."
            + (diff === 0 ? "" : " (판매가 " + soldPc.price.toLocaleString("ko-KR") + "원에서 "
                + Math.abs(diff).toLocaleString("ko-KR") + "원 " + (diff < 0 ? "깎음)" : "더 받음)"));
    }
    $("#soldNotice").text(text).toggleClass("pc-sold-bad", value === null);
}

function confirmSold() {
    const $btn = $("#btnConfirmSold");
    if (!soldPc || $btn.prop("disabled")) return;
    const value = readSoldPrice();
    if (value === null) {
        $("#soldPrice").focus();
        return;
    }
    $btn.prop("disabled", true);   // 두 번 눌리지 않게
    putPcStatus(soldPc, "SOLD_OUT", value, function () { $btn.prop("disabled", false); });
}

// ===== 메모 (관리자만) =====

let memoPc = null;   // 메모 창에 띄운 PC

function openMemoModal(pc) {
    memoPc = pc;
    $("#memoPcName").text(pc.name);
    $("#memoText").val(pc.memo || "");
    $("#memoModal").css("display", "flex");
    $("#memoText").focus();
}

function closeMemoModal() {
    memoPc = null;
    $("#memoModal").hide();
}

// 메모만 따로 저장한다 (이름·가격·상태는 안 건드림). 비우고 저장하면 메모가 지워진다
function saveMemo() {
    if (!memoPc) return;
    const $btn = $("#btnSaveMemo").prop("disabled", true);

    $.ajax({
        url: "/api/v1/pcs/" + memoPc.pcId + "/memo",
        type: "PUT",
        contentType: "application/json",
        data: JSON.stringify({ memo: $("#memoText").val() }),
        success: function () {
            closeMemoModal();
            loadPcList();
        },
        error: function (xhr) {
            handleAdminError(xhr, "메모를 저장하지 못했습니다.");
        },
        complete: function () {
            $btn.prop("disabled", false);
        }
    });
}

// ===== 등록한 지 며칠 =====

const OLD_PC_DAYS = 14;   // 이 날짜만큼 지나면 색을 바꿔서 눈에 띄게

// 등록일부터 며칠 지났는지 (시간은 빼고 날짜만 비교, 오늘 등록 = 0). 등록일이 없으면 null
function daysSince(regDt) {
    if (!regDt) return null;
    const d = regDt.substring(0, 10).split("-").map(Number);
    const now = new Date();
    return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
        - Date.UTC(d[0], d[1] - 1, d[2])) / 86400000);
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

// ===== 판매글 (당근에 올릴 글) =====
// 정해둔 양식에 부품 이름을 끼워 넣는다 (AI 없이 빈칸 채우기)
// 실제 이름·클럭·게임 이름 같은 건 창에서 직접 고쳐서 복사하면 된다

// 판매글 창에 띄운 PC와 부품 (사무용/게임용 바꿀 때 다시 만들려고 기억해 둔다)
let postPc = null;
let postParts = null;

function openSalePost(pc) {
    postPc = pc;
    postParts = null;
    $("#postTitle").val(pc.name);
    $("#postModeNotice").text("");
    $("#postBody").val("불러오는 중...");
    $("#postCopied").text("");
    $("#postModal").css("display", "flex");

    $.ajax({
        url: "/api/v1/pcs/" + pc.pcId + "/parts",
        type: "GET",
        dataType: "JSON",
        success: function (parts) {
            // 부품 고르기 기능 전에 등록한 PC는 부품 구성이 없다 -> 스펙 글을 읽어서 부품 목록처럼 만든다
            const fromSpecs = parts.length === 0;
            if (fromSpecs) parts = specsToParts(pc.specs);
            postParts = parts;

            // 처음엔 부품을 보고 자동으로 글 종류를 고른다
            const tier = pcTier(parts);
            $('input[name="postMode"][value="' + tier + '"]').prop("checked", true);
            $("#postModeNotice").text(
                (fromSpecs ? "(부품 구성 없이 등록된 PC라 스펙 글에서 읽었어요) " : "")
                + "(" + TIER_REASON[tier] + ")");
            $("#postBody").val(buildSalePost(pc, parts, tier));
        },
        error: function (xhr) {
            closeSalePost();
            handleAdminError(xhr, "부품 구성을 불러오지 못했습니다.");
        }
    });
}

function closeSalePost() {
    $("#postModal").hide();
}

// 예전 PC(부품 구성 없음)의 스펙 글을 부품 목록 모양으로 바꾸기
// "i5-4570 / H81M-DS2V / 삼성 DDR3 4GB ×2 / ..." -> [{ itemType: "CPU", modelName: "i5-4570", ... }, ...]
// 이름에 들어간 글자로 종류를 짐작한다. 못 알아보면 "ETC" (사양에 그대로 나옴)
const SPEC_RULES = [
    ["MONITOR", /모니터|인치/i],
    ["KEYBOARD", /키보드/i],
    ["MOUSE", /마우스/i],
    ["SPEAKER", /스피커|사운드바/i],
    ["SSD", /ssd|nvme|m\.2/i],
    ["HDD", /hdd|하드/i],
    ["RAM", /ddr\d|램|\bram\b|^\d+\s*gb$/i],   // "16GB"처럼 용량만 있는 줄도 램으로 본다
    ["VGA", /\b(gtx|rtx|gt|rx|r7|r9|hd)\s?\d|radeon|라데온|지포스|geforce|그래픽/i],
    ["CPU", /\bi[3579][- ]\d|celeron|pentium|셀러론|펜티엄|ryzen|라이젠|athlon|애슬론|xeon|제온|\bcpu\b/i],
    ["POWER", /파워|\d{3,4}\s*w\b/i],
    ["CASE", /케이스|타워|\bcase\b/i],
    ["BOARD", /메인보드|보드|\b[hbzxa]\d{2,3}/i]
];

function specsToParts(specs) {
    return (specs || "").split(/\s*\/\s*|\n/)
        .map(function (s) { return s.trim(); })
        .filter(function (s) { return s !== ""; })
        .map(function (line) {
            // 앞에 붙은 "CPU :" 같은 이름표는 뗀다
            let name = line.replace(/^(cpu|램|ram|ssd|hdd|그래픽카드|vga|파워|케이스|메인보드|보드)\s*[:：]\s*/i, "");

            // 끝에 붙은 ×2 / x2 는 수량으로
            let quantity = 1;
            const q = name.match(/\s*[×x]\s*(\d+)\s*$/i);
            if (q) {
                quantity = Number(q[1]);
                name = name.slice(0, q.index);
            }

            const rule = SPEC_RULES.find(function (r) { return r[1].test(name); });
            const part = { itemType: rule ? rule[0] : "ETC", modelName: name, quantity: quantity,
                manufacturer: null, generation: null };

            if (part.itemType === "CPU") {
                if (/ryzen|라이젠|athlon|애슬론|amd/i.test(name)) part.manufacturer = "AMD";
                else part.manufacturer = "Intel";
                // i5-4570 -> 4세대, i5-10400 -> 10세대 (4자리면 첫 숫자, 5자리면 앞 두 숫자)
                const m = name.match(/\bi[3579][- ](\d{4,5})/i);
                if (m) part.generation = String(m[1].length === 5 ? m[1].slice(0, 2) : m[1].charAt(0));
            }
            return part;
        });
}

// 사무용 글로 쓸지: 그래픽카드가 없거나, 딱 봐도 사양이 낮으면
//   - CPU가 셀러론·펜티엄·애슬론이거나 인텔 3세대 이하 (AMD는 세대 번호로 판단 안 함)
//   - 램 합계가 4GB 이하
//   - 그래픽카드가 GT 710/730/1030 같은 GT급 (게임용이 아님)
function isOfficePc(parts) {
    const cpu = parts.find(function (p) { return p.itemType === "CPU"; });
    const vga = parts.find(function (p) { return p.itemType === "VGA"; });
    if (!vga) return true;

    if (cpu) {
        if (/celeron|pentium|athlon|셀러론|펜티엄|애슬론/i.test(cpu.modelName)) return true;
        // 인텔 3세대 이하만 (라이젠은 세대 번호 뜻이 달라서 3000번대도 여기 걸리면 안 됨)
        if (!/amd/i.test(cpu.manufacturer || "")
            && /^\d+$/.test(cpu.generation || "") && Number(cpu.generation) <= 3) return true;
    }

    let ramGb = 0, ramKnown = false;
    parts.filter(function (p) { return p.itemType === "RAM"; }).forEach(function (p) {
        const m = p.modelName.match(/(\d+)\s*GB/i);
        if (m) { ramGb += Number(m[1]) * p.quantity; ramKnown = true; }
    });
    if (ramKnown && ramGb <= 4) return true;

    if (/^\s*GT\s/i.test(vga.modelName)) return true;
    return false;
}

// ===== 글 종류: 상급 게임용(high) / 중저사양 게임용(mid) / 사무용(office) =====
// 그래픽카드를 기준으로 나누고, CPU가 너무 낮으면 한 단계 내린다
//   상급   : RTX 전부, GTX 1070·1080·1660, RX 5600 이상·6000번대 이상 (+ CPU 6세대 이상 또는 라이젠)
//   중저사양: 그 밖의 GTX·RX·R7/R9 (1050·1060, 900·700번대, RX 470/570/580 ...)
//   사무용  : 그래픽카드 없음, GT급, 셀러론·펜티엄, 3세대 이하, 램 4GB 이하 (isOfficePc)
const TIER_REASON = {
    high: "그래픽카드가 좋아서 상급 게임용으로 골랐어요",
    mid: "게임용 그래픽카드가 있어서 중저사양 게임용으로 골랐어요",
    office: "그래픽카드가 없거나 사양이 낮아서 사무용으로 골랐어요"
};

function pcTier(parts) {
    if (isOfficePc(parts)) return "office";

    const vga = parts.find(function (p) { return p.itemType === "VGA"; });
    const cpu = parts.find(function (p) { return p.itemType === "CPU"; });
    const name = vga.modelName;

    let highVga = false;
    if (/rtx/i.test(name)) highVga = true;
    const gtx = name.match(/gtx\s?(\d{3,4})/i);
    if (gtx && (Number(gtx[1]) === 1070 || Number(gtx[1]) === 1080 || Number(gtx[1]) >= 1600)) highVga = true;
    const rx = name.match(/rx\s?(\d{3,4})/i);
    if (rx && Number(rx[1]) >= 5600) highVga = true;

    // CPU가 너무 낮으면(5세대 이하 인텔) 그래픽카드가 좋아도 중저사양으로
    const cpuOk = !cpu || /amd/i.test(cpu.manufacturer || "")
        || !/^\d+$/.test(cpu.generation || "") || Number(cpu.generation) >= 6;

    return (highVga && cpuOk) ? "high" : "mid";
}

// 판매글 본문 만들기 (tier: "high" / "mid" / "office")
// 사양 부분은 부품 이름 그대로, 본문은 사장님 양식을 바탕으로 글 종류에 맞게 꾸민다
function buildSalePost(pc, parts, tier) {
    const office = tier === "office";
    const high = tier === "high";

    // 부품 종류별로 모으기 (램처럼 여러 줄일 수 있어서 배열)
    const by = {};
    parts.forEach(function (p) {
        (by[p.itemType] = by[p.itemType] || []).push(p);
    });
    const first = function (type) { return by[type] ? by[type][0] : null; };
    const qty = function (p) { return p.quantity > 1 ? " ×" + p.quantity : ""; };
    // 이름에 이미 그 단어가 있으면 또 붙이지 않는다 ("SSD 120GB SSD" 안 되게)
    const withWord = function (name, word) {
        return name.toLowerCase().indexOf(word.toLowerCase()) !== -1 ? name : name + " " + word;
    };

    const cpu = first("CPU");
    const isIntel = cpu && /intel|인텔/i.test(cpu.manufacturer || "");
    const isAmd = cpu && /amd/i.test(cpu.manufacturer || "");
    const gen = (cpu && /^\d+$/.test(cpu.generation || "")) ? cpu.generation + "세대" : "";

    const rams = by["RAM"] || [];
    const ramCount = rams.reduce(function (n, p) { return n + p.quantity; }, 0);
    const dualChannel = ramCount >= 2;   // 램 2개 이상 = 듀얼채널
    let ramTotal = 0, ramKnown = rams.length > 0;
    rams.forEach(function (p) {
        const m = p.modelName.match(/(\d+)\s*GB/i);
        if (m) ramTotal += Number(m[1]) * p.quantity; else ramKnown = false;
    });

    const ssds = by["SSD"] || [];
    const nvme = ssds.some(function (p) { return /nvme/i.test(p.modelName + " " + (p.generation || "")); });
    const vga = first("VGA");
    const pcCase = first("CASE");

    // ----- 사양 -----
    const lines = ["사양"];
    if (cpu) lines.push("CPU : " + (gen ? gen + " " : "") + cpu.modelName + " 프로세서");
    (by["BOARD"] || []).forEach(function (p) { lines.push(withWord(p.modelName, "메인보드")); });
    rams.forEach(function (p) { lines.push(withWord(p.modelName, "램") + qty(p)); });
    if (ramCount > 1 && ramKnown) {
        lines.push("(램 총 " + ramTotal + "GB" + (dualChannel ? ", 듀얼채널" : "") + ")");
    }
    ssds.forEach(function (p) { lines.push(withWord(p.modelName, "SSD") + qty(p)); });
    (by["HDD"] || []).forEach(function (p) { lines.push(withWord(p.modelName, "HDD") + qty(p)); });
    lines.push(vga ? withWord(vga.modelName, "그래픽카드") : "내장그래픽");
    (by["POWER"] || []).forEach(function (p) { lines.push(withWord(p.modelName, "파워")); });
    (by["CASE"] || []).forEach(function (p) { lines.push(withWord(p.modelName, "케이스")); });
    // 스펙 글에서 종류를 못 알아본 줄은 그대로 사양에 넣는다
    (by["ETC"] || []).forEach(function (p) { lines.push(p.modelName); });

    // ----- 소개 (게임 얘기는 여기서 한 번만) -----
    lines.push("");
    if (isIntel && gen) lines.push("인텔 " + gen + " 컴퓨터입니다");
    else if (isAmd) lines.push("AMD 라이젠 컴퓨터입니다");
    else lines.push("컴퓨터입니다");

    if (high) {
        lines.push("고사양 게임도 무리 없이 돌아가는 게이밍 PC입니다");
        lines.push("배그, 로스트아크, 오버워치 같은 게임 잘 됩니다");
    } else if (tier === "mid") {
        lines.push("사무용은 물론 간단한 게임까지 가능합니다");
        lines.push("롤, 피파, 메이플 같은 게임 잘 됩니다");
    } else {
        lines.push("사무용으로 딱 좋습니다");
        lines.push("문서 작업, 인터넷, 유튜브, 인강용으로 충분합니다");
    }

    // ----- 램 -----
    if (dualChannel) {
        lines.push("");
        lines.push(office
            ? "램은 듀얼채널로 구성돼 있어서 창 여러 개 띄워도 쾌적합니다"
            : "램은 듀얼채널로 구성돼 있어서 프레임 방어가 좋습니다");
    }

    // ----- SSD -----
    if (ssds.length > 0) {
        lines.push("");
        lines.push(nvme
            ? "NVMe SSD라 부팅이랑 프로그램 실행이 엄청 빠릅니다"
            : "SSD 있어서 느리지 않고 좋습니다");
        lines.push("속도 사진으로 확인하세요");
    }

    // ----- 그래픽카드 (게임 얘기는 위에서 했으니 여기선 카드 소개 + 듀얼모니터만) -----
    if (vga) {
        lines.push("");
        if (high) {
            lines.push("그래픽카드는 " + vga.modelName + " 들어가 있어서");
            lines.push("옵션 올려도 여유 있고 듀얼모니터 세팅도 가능합니다");
        } else if (tier === "mid") {
            lines.push("그래픽카드는 " + vga.modelName + " 들어가 있고");
            lines.push("듀얼모니터 세팅도 가능합니다");
        } else {
            lines.push("그래픽카드 " + vga.modelName + " 있어서 듀얼모니터 세팅 가능합니다");
        }
    }

    // ----- 케이스 -----
    if (pcCase) {
        const cname = pcCase.modelName;
        const isNew = /새/.test(cname + " " + (pcCase.generation || ""));
        const glass = /강화유리|아크릴|어항/.test(cname);
        const led = /led/i.test(cname) && !/led\s*(없|x|no)/i.test(cname);

        lines.push("");
        if (isNew) {
            // 이름이 그냥 "새 케이스"면 한 줄로, 아니면 이름 + 새 제품 안내
            if (/^새\s*케이스$/.test(cname.trim())) {
                lines.push("케이스는 새 제품이라 흠집 없이 깔끔합니다");
            } else {
                lines.push("케이스는 " + cname + " 이고");
                lines.push("새 제품이라 흠집 없이 깔끔합니다");
            }
        } else {
            lines.push("케이스는 " + cname + " 입니다");
        }
        if (glass && led) lines.push("옆면이 투명해서 내부 LED가 이쁘게 보입니다");
        else if (glass) lines.push("옆면이 투명해서 내부가 깔끔하게 보입니다");
        else if (led) lines.push("LED 들어와서 이쁩니다");
    }

    // ----- 모니터·키보드·마우스·스피커 -----
    const monitor = first("MONITOR");
    const extras = [["KEYBOARD", "키보드"], ["MOUSE", "마우스"], ["SPEAKER", "스피커"]]
        .filter(function (e) { return by[e[0]]; });
    if (monitor || extras.length > 0) lines.push("");
    if (monitor) lines.push("모니터는 " + monitor.modelName + " 같이 드립니다");
    if (extras.length > 0) {
        lines.push(extras.map(function (e) { return e[1]; }).join(" ")
            + "는 " + extras.map(function (e) { return first(e[0]).modelName; }).join(", ") + " 같이 드립니다");
    }

    lines.push("");
    lines.push("궁금한 점 있으시면 편하게 채팅 주세요");

    return lines.join("\n");
}

// 제목과 본문을 한 번에 복사 (당근은 제목 칸이 따로라서 제목은 첫 줄로 넣고, 따로 복사 버튼도 둔다)
function copySalePost() {
    copyText($("#postBody").val(), "본문을 복사했어요. 당근 글쓰기에 붙여넣으세요.");
}

// 클립보드 복사: 최신 방식(https, localhost에서만 됨) -> 안 되면 옛날 방식
function copyText(text, doneMsg) {
    const done = function () { $("#postCopied").text(doneMsg); };
    const fallback = function () {
        const $tmp = $("<textarea>").val(text).css({ position: "fixed", top: "-1000px" }).appendTo("body");
        $tmp[0].select();
        try {
            document.execCommand("copy");
            done();
        } catch (e) {
            $("#postCopied").text("복사가 안 됐어요. 글을 직접 드래그해서 복사해 주세요.");
        }
        $tmp.remove();
    };
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, fallback);
    } else {
        fallback();
    }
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
