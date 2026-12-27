// 주변기기 화면: 키보드·마우스·스피커를 한 화면에서 (종류 버튼 → 목록 조회 → 표시 → 입고)
// 다른 부품 화면과 달리 버튼이 바꾸는 건 generation이 아니라 부품 종류(itemType)다
// 조회는 공용 API(getPartListWithStock)를 쓴다
$(document).ready(function () {
    console.log("주변기기 페이지 JS 실행");

    // 종류 코드 -> 화면 이름. DB에 넣을 때 generation 값도 이 이름으로 넣었다
    const TYPE_LABEL = { KEYBOARD: "키보드", MOUSE: "마우스", SPEAKER: "스피커" };

    // 주소의 ?type= 값으로 처음 선택할 종류를 정한다 (없거나 이상하면 키보드)
    let selectedType = new URLSearchParams(location.search).get("type");
    if (!TYPE_LABEL[selectedType]) {
        selectedType = "KEYBOARD";
    }
    $(".socket-btn").removeClass("active");
    $(".socket-btn[data-type='" + selectedType + "']").addClass("active");

    // 화면에 문자열을 넣기 전에 특수문자를 안전하게 바꾼다.
    function esc(text) {
        return $("<div>").text(text == null ? "" : text).html();
    }

    // [함수 1] AJAX 데이터 통신 전담 함수
    function getPartList() {
        $.ajax({
            url: "/model/v1/getPartListWithStock?itemType=" + selectedType
                + "&generation=" + encodeURIComponent(TYPE_LABEL[selectedType]),
            type: "GET",
            dataType: "JSON"
        }).then(
            function (list) {
                console.log("수신 데이터:", list);
                renderPartList(list);
            },
            function (xhr) {
                if (xhr.status === 401 || xhr.status === 403) {
                    alert("로그인이 필요합니다. 로그인해 주세요.");
                    // 확인(또는 Enter)을 누르면 로그인 창으로 이동
                    location.href = "/html/ss/login.html";
                    return;
                }
                console.log("조회 에러:", xhr);
                $("#partList").html("<div class='board-empty'>목록을 불러오지 못했습니다.</div>");
            }
        );
    }

    // [함수 2] 화면 렌더링 전담 함수
    function renderPartList(list) {
        let html = "";

        $("#partTitle").text(TYPE_LABEL[selectedType] + " (" + list.length + ")");

        if (!list || list.length === 0) {
            html = "<div class='board-empty'>등록된 항목이 없습니다.</div>";
        } else {
            // 등록한 순서(model_id)대로 정렬
            list.sort(function (a, b) { return a.modelId - b.modelId; });

            // 브랜드 구분이 없으니 종류 이름 하나로 묶는다
            // 객체 키는 처음 넣은 순서가 유지되므로 정렬 순서 그대로 그룹이 만들어진다.
            let groups = {};
            list.forEach(function (part) {
                let key = TYPE_LABEL[selectedType];
                if (!groups[key]) {
                    groups[key] = [];
                }
                groups[key].push(part);
            });

            // 순서는 등록 순서(model_id) 그대로

            Object.keys(groups).forEach(function (manufacturer) {
                html += "<section class='board-group'>";
                html += "<h3>" + esc(manufacturer) + "<span class='count'>" + groups[manufacturer].length + "개 모델</span></h3>";

                groups[manufacturer].forEach(function (part) {
                    let stockText = "";
                    let stockClass = "";

                    if (part.quantity === null) {
                        stockText = "재고 미등록";
                        stockClass = "stock-null";
                    } else if (part.quantity === 0) {
                        stockText = "품절";
                        stockClass = "stock-zero";
                    } else {
                        stockText = "재고 " + part.quantity + "개";
                        stockClass = "stock-ok";
                    }

                    html +=
                        "<div class='board-item'>"
                        + "<div class='board-model'>" + esc(part.modelName) + "</div>"
                        + "<div class='board-right'>"
                        + "<div class='" + stockClass + "'>" + stockText + "</div>"
                        + "<button type='button' class='stock-in-btn' data-model-id='" + part.modelId + "'>입고</button>"
                        + "</div>"
                        + "</div>";
                });

                html += "</section>";
            });
        }

        $("#partList").html(html);
    }

    // 종류 버튼 클릭 시 선택 표시를 바꾸고 목록을 다시 조회한다.
    $(".socket-btn").on("click", function () {
        selectedType = $(this).data("type");
        $(".socket-btn").removeClass("active");
        $(this).addClass("active");
        getPartList();
    });

    // 입고 버튼: 수량을 묻고 입고 API를 호출한 뒤 목록을 새로 불러온다.
    $("#partList").on("click", ".stock-in-btn", function () {
        const $btn = $(this);
        const modelId = $btn.data("model-id");
        const modelName = $btn.closest(".board-item").find(".board-model").text();

        const input = prompt(modelName + "\n입고 수량을 입력하세요.", "1");
        if (input === null) {
            return;   // 취소를 누른 경우
        }

        const quantity = Number(input);
        if (!Number.isInteger(quantity) || quantity < 1) {
            alert("입고 수량은 1 이상의 정수로 입력해 주세요.");
            return;
        }

        $btn.prop("disabled", true);   // 두 번 눌러 중복 입고되는 걸 막는다.

        $.ajax({
            url: "/inventory/v1/stockIn",
            type: "POST",
            contentType: "application/json",
            data: JSON.stringify({ modelId: modelId, quantity: quantity }),
            success: function () {
                getPartList();   // 늘어난 재고 반영
                $(document).trigger("stock:changed");   // 다이소 풀세트 상자도 다시 불러오게 알린다
            },
            error: function (xhr) {
                if (xhr.status === 401 || xhr.status === 403) {
                    alert("로그인이 필요합니다. 로그인해 주세요.");
                    // 확인(또는 Enter)을 누르면 로그인 창으로 이동
                    location.href = "/html/ss/login.html";
                } else if (xhr.responseJSON && xhr.responseJSON.message) {
                    alert(xhr.responseJSON.message);
                } else {
                    alert("입고에 실패했습니다. (" + xhr.status + ")");
                }
            },
            complete: function () {
                $btn.prop("disabled", false);
            }
        });
    });

    // 다이소 풀세트를 입고/출고하면(peripheralSet.js) 지금 보고 있는 목록도 새로 불러온다
    $(document).on("set:changed", getPartList);

    // 페이지 진입 시 선택된 종류의 목록을 불러온다.
    getPartList();
});
