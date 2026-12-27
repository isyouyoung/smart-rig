// 주변기기 화면의 "다이소 풀세트" 상자
// 다이소 키보드 + 마우스 + 스피커를 세트 수만큼 한 번에 입고/출고한다
//   입고: POST /inventory/v1/stockInBulk  (매입 등록 화면과 같은 API)
//   출고: POST /inventory/v1/stockOutBulk
// 서버에서 3개가 한 트랜잭션이라, 하나라도 실패하면 셋 다 취소된다
$(function () {

    // generation: DB에 넣을 때 쓴 값 (peripheral.js의 TYPE_LABEL과 같다)
    const SET_TYPES = [
        { itemType: "KEYBOARD", label: "키보드" },
        { itemType: "MOUSE", label: "마우스" },
        { itemType: "SPEAKER", label: "스피커" }
    ];

    // 입고 창과 출고 창의 다른 부분만 모아둔 것
    const MODES = {
        IN: {
            title: "다이소 풀세트 입고",
            help: "키보드, 마우스, 스피커가 세트 수만큼 각각 늘어나요.",
            memoLabel: "메모", memo: "다이소 풀세트",
            amountLabel: "구매 금액 (총액, 원)",
            submit: "입고", url: "/inventory/v1/stockInBulk"
        },
        OUT: {
            title: "다이소 풀세트 출고",
            help: "키보드, 마우스, 스피커가 세트 수만큼 각각 빠져요.",
            memoLabel: "사유", memo: "다이소 풀세트 판매",
            amountLabel: "받은 금액 (총액, 원)",
            submit: "출고", url: "/inventory/v1/stockOutBulk"
        }
    };

    let setParts = [];   // [{ modelId, label, quantity }] 3개
    let mode = "IN";

    loadSet();
    $(document).on("stock:changed", loadSet);   // 아래 목록에서 하나만 입고했을 때

    $("#btnSetIn").on("click", function () { openDialog("IN"); });
    $("#btnSetOut").on("click", function () { openDialog("OUT"); });
    $("#btnSetCancel").on("click", function () { $("#setDialog")[0].close(); });
    $("#setForm").on("submit", function (e) {
        e.preventDefault();
        submitSet();
    });

    // 종류 3개의 목록을 동시에 불러와서, 각각 "다이소"가 들어간 부품을 찾는다
    function loadSet() {
        $.when.apply($, SET_TYPES.map(function (t) {
            return $.ajax({
                url: "/model/v1/getPartListWithStock",
                type: "GET",
                data: { itemType: t.itemType, generation: t.label },
                dataType: "JSON"
            });
        })).then(
            function () {
                const responses = arguments;   // 요청마다 [데이터, 상태, xhr]
                const missing = [];

                setParts = SET_TYPES.map(function (t, i) {
                    const part = responses[i][0].find(isDaiso);
                    if (!part) {
                        missing.push(t.label);
                        return null;
                    }
                    return { modelId: part.modelId, label: t.label, quantity: part.quantity || 0 };
                });

                renderSet(missing);
            },
            function () {
                // 로그인 만료 안내는 peripheral.js가 이미 하니까 여기서는 글자로만
                setButtons(false, false);
                $("#setStock").empty().append($("<li>").text("재고를 불러오지 못했습니다."));
            }
        );
    }

    function isDaiso(part) {
        return [part.manufacturer, part.series, part.modelName].join(" ").indexOf("다이소") !== -1;
    }

    function renderSet(missing) {
        const $ul = $("#setStock").empty();

        if (missing.length > 0) {
            setButtons(false, false);
            $ul.append($("<li>").text("이름에 '다이소'가 들어간 부품이 없어요: " + missing.join(", ")));
            return;
        }

        setParts.forEach(function (p) {
            $ul.append(
                $("<li>").toggleClass("set-zero", p.quantity === 0)
                    .text(p.label + " " + p.quantity + "개"));
        });

        setButtons(true, maxSets() > 0);
    }

    function setButtons(canIn, canOut) {
        $("#btnSetIn").prop("disabled", !canIn);
        $("#btnSetOut").prop("disabled", !canOut)
            .attr("title", canIn && !canOut ? "셋 중 재고가 없는 부품이 있어요" : null);
    }

    // 지금 나갈 수 있는 세트 수 = 셋 중 가장 적은 재고
    function maxSets() {
        return Math.min.apply(null, setParts.map(function (p) { return p.quantity; }));
    }

    function openDialog(newMode) {
        mode = newMode;
        const m = MODES[mode];

        $("#setForm")[0].reset();
        $("#setError").text("");
        $("#setDialogTitle").text(m.title);
        $("#setDialogHelp").text(m.help + (mode === "OUT" ? " (최대 " + maxSets() + "세트)" : ""));
        $("#setMemoLabel").text(m.memoLabel);
        $("#setMemo").val(m.memo);
        $("#setAmountLabel").text(m.amountLabel);
        $("#btnSetSubmit").text(m.submit);
        $("#setQuantity").val(1).attr("max", mode === "OUT" ? maxSets() : null);

        $("#setDialog")[0].showModal();
        $("#setQuantity").trigger("select");
    }

    function submitSet() {
        const m = MODES[mode];
        const quantity = Number($("#setQuantity").val());
        const memo = $("#setMemo").val().trim();
        const amountText = $("#setAmount").val();
        const amount = amountText === "" ? null : Number(amountText);

        if (!memo) {
            $("#setError").text(m.memoLabel + "를 입력해 주세요.");
            return;
        }

        const items = setParts.map(function (p) {
            return { modelId: p.modelId, quantity: quantity };
        });
        const body = mode === "IN"
            ? { items: items, memo: memo, accountAmount: amount }
            : { items: items, reason: memo, receivedAmount: amount };

        const $btn = $("#btnSetSubmit").prop("disabled", true);   // 두 번 눌러 중복 처리되는 것 방지
        $("#setError").text("");

        $.ajax({
            url: m.url,
            type: "POST",
            contentType: "application/json",
            data: JSON.stringify(body),
            dataType: "JSON"
        }).then(
            function () {
                $("#setDialog")[0].close();
                $("#setNotice").text(
                    "다이소 풀세트 " + quantity + "세트를 " + m.submit + "했어요."
                    + (amount > 0
                        ? " 계좌 " + (mode === "IN" ? "출금 " : "입금 ") + amount.toLocaleString("ko-KR") + "원"
                        : ""));
                loadSet();
                $(document).trigger("set:changed");   // 아래 목록도 새로 (peripheral.js)
            },
            function (xhr) {
                if (xhr.status === 401 || xhr.status === 403) {
                    alert("로그인이 필요합니다. 로그인해 주세요.");
                    location.href = "/html/ss/login.html";
                    return;
                }
                const res = xhr.responseJSON;
                $("#setError").text(res && res.message
                    ? res.message
                    : m.submit + "하지 못했습니다. (" + xhr.status + ")");
            }
        ).always(function () {
            $btn.prop("disabled", false);
        });
    }
});
