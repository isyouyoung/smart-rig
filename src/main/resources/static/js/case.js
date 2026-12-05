// 케이스 화면: ssd.js와 같은 구조 (크기 버튼 → 목록 조회 → 색상별로 묶어서 표시 → 입고)
// 케이스는 브랜드가 없어서 제조사 대신 색상(series 칸)으로 묶는다
// 조회는 공용 API(getPartListWithStock)를 쓴다
$(document).ready(function () {
    console.log("케이스 페이지 JS 실행");

    const ITEM_TYPE = "CASE";
    let selectedGeneration = "미들타워";

    // 화면에 문자열을 넣기 전에 특수문자를 안전하게 바꾼다.
    function esc(text) {
        return $("<div>").text(text == null ? "" : text).html();
    }

    // [함수 1] AJAX 데이터 통신 전담 함수
    function getPartList() {
        $.ajax({
            url: "/model/v1/getPartListWithStock?itemType=" + ITEM_TYPE
                + "&generation=" + encodeURIComponent(selectedGeneration),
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

        $("#partTitle").text(selectedGeneration + " 케이스 (" + list.length + ")");

        if (!list || list.length === 0) {
            html = "<div class='board-empty'>이 크기에 등록된 케이스가 없습니다.</div>";
        } else {
            // 등록한 순서(model_id)대로 정렬 → 제조사 그룹이 삼성전자, SK하이닉스 순으로 만들어진다.
            list.sort(function (a, b) { return a.modelId - b.modelId; });

            // 색상(series)별로 묶는다. 색상이 없는 줄(완제품, 슬림)은 "기타"
            // 객체 키는 처음 넣은 순서가 유지되므로 정렬 순서 그대로 그룹이 만들어진다.
            let groups = {};
            list.forEach(function (part) {
                let key = part.series || "기타";
                if (!groups[key]) {
                    groups[key] = [];
                }
                groups[key].push(part);
            });

            // 같은 색상 안에서는 일반 → 아크릴 → 강화유리 순, 같은 측면이면 LED 없는 것 먼저
            Object.keys(groups).forEach(function (manufacturer) {
                groups[manufacturer].sort(function (a, b) {
                    return getSideRank(a.modelName) - getSideRank(b.modelName);
                });
            });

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

    // 이름으로 정렬 순서 정하기: 일반 0, 아크릴 10, 강화유리 20 (+ LED면 1)
    // "미들타워 블랙 강화유리 LED" -> 21, "미들타워 블랙 일반" -> 0
    function getSideRank(name) {
        name = name || "";
        let rank = 0;
        if (name.indexOf("아크릴") !== -1) rank = 10;
        if (name.indexOf("강화유리") !== -1) rank = 20;
        if (name.indexOf("LED") !== -1) rank += 1;
        return rank;
    }

    // 크기 버튼 클릭 시 선택 표시를 바꾸고 목록을 다시 조회한다.
    $(".socket-btn").on("click", function () {
        selectedGeneration = $(this).data("generation");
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

    // 페이지 진입 시 기본 크기(미들타워) 목록을 불러온다.
    getPartList();
});
