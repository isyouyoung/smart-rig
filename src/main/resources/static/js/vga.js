// 그래픽카드 화면: ssd.js와 같은 구조 (시리즈 버튼 → 목록 조회 → series별로 묶어서 표시 → 입고)
// 브랜드 없이 칩셋 기준. series 칸(GT/GTX/RTX, AMD는 R7/R9 200 등)으로 묶는다
// 조회는 공용 API(getPartListWithStock)를 쓴다
$(document).ready(function () {
    console.log("그래픽카드 페이지 JS 실행");

    const ITEM_TYPE = "VGA";
    let selectedGeneration = "GTX 10";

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

        $("#partTitle").text(selectedGeneration + " 그래픽카드 (" + list.length + ")");

        if (!list || list.length === 0) {
            html = "<div class='board-empty'>이 시리즈에 등록된 그래픽카드가 없습니다.</div>";
        } else {
            // 등록한 순서(model_id)대로 정렬 → GT가 GTX보다 먼저, 낮은 모델부터
            list.sort(function (a, b) { return a.modelId - b.modelId; });

            // series별로 묶는다 (GT / GTX / RTX, AMD는 R7/R9 200, RX 400/500 ...). 없으면 "기타"
            // 객체 키는 처음 넣은 순서가 유지되므로 정렬 순서 그대로 그룹이 만들어진다.
            let groups = {};
            list.forEach(function (part) {
                let key = part.series || "기타";
                if (!groups[key]) {
                    groups[key] = [];
                }
                groups[key].push(part);
            });

            // 묶음 안에서는 이름 기준으로 정렬 (램 화면처럼 이름에서 숫자를 꺼내 비교)
            // 칩 번호 → 접미사(없음 < SUPER/X < Ti/XT < XTX) → 메모리 작은 순
            // 예) GTX 750 1GB → GTX 750 Ti 1GB → GTX 750 Ti 2GB → GTX 760 2GB
            // 나중에 등록한 카드(model_id가 큰 카드)도 제자리에 들어간다.
            Object.keys(groups).forEach(function (series) {
                groups[series].sort(function (a, b) {
                    return (getChipNumber(a.modelName) - getChipNumber(b.modelName))
                        || (getSuffixRank(a.modelName) - getSuffixRank(b.modelName))
                        || (getMemory(a.modelName) - getMemory(b.modelName));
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

    // 이름에서 칩 번호 꺼내기: 3~4자리 숫자 하나
    // "GTX 750 Ti 1GB" -> 750, "R9 270X 2GB" -> 270 (R9의 9는 1자리라 안 걸린다)
    // "2GB"처럼 GB에 붙은 숫자는 \b 때문에 안 걸린다.
    function getChipNumber(name) {
        const m = /\b(\d{3,4})/.exec(name || "");
        return m ? Number(m[1]) : 0;
    }

    // 칩 번호 바로 뒤 접미사 순위: 없음 0 → SUPER/X 1 → Ti/XT 2 → XTX 3
    // "1660" < "1660 SUPER" < "1660 Ti", "270" < "270X", "6600" < "6600 XT"
    function getSuffixRank(name) {
        const m = /\b\d{3,4}\s*(XTX|XT|X|Ti|SUPER)\b/i.exec(name || "");
        if (!m) {
            return 0;
        }
        const ranks = { "SUPER": 1, "X": 1, "TI": 2, "XT": 2, "XTX": 3 };
        return ranks[m[1].toUpperCase()] || 0;
    }

    // 이름에서 메모리 꺼내기(GB 단위): "1GB" -> 1, "512MB" -> 0.5
    function getMemory(name) {
        const gb = /(\d+)\s*GB/i.exec(name || "");
        if (gb) {
            return Number(gb[1]);
        }
        const mb = /(\d+)\s*MB/i.exec(name || "");
        return mb ? Number(mb[1]) / 1024 : 0;
    }

    // 시리즈 버튼 클릭 시 선택 표시를 바꾸고 목록을 다시 조회한다.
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

    // 페이지 진입 시 기본 시리즈(GTX 10) 목록을 불러온다.
    getPartList();
});
