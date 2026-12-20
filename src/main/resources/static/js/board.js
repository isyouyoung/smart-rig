$(document).ready(function () {
    console.log("메인보드 페이지 JS 실행");

    let selectedSocket = "LGA1151";
    let highlightId = null;   // 방금 등록한 보드 (목록에서 한 번 강조해서 보여준다)

    // 화면에 문자열을 넣기 전에 특수문자를 안전하게 바꾼다.
    function esc(text) {
        return $("<div>").text(text == null ? "" : text).html();
    }

    // [함수 1] AJAX 데이터 통신 전담 함수
    function getBoardList() {
        $.ajax({
            url: "/model/v1/getBoardListWithStockBySocket?socket=" + encodeURIComponent(selectedSocket),
            type: "GET",
            dataType: "JSON"
        }).then(
            function (list) {
                console.log("수신 데이터:", list);
                renderBoardList(list);
            },
            function (xhr) {
                if (xhr.status === 401 || xhr.status === 403) {
                    alert("로그인이 필요합니다. 로그인해 주세요.");
                    // 확인(또는 Enter)을 누르면 로그인 창으로 이동
                    location.href = "/html/ss/login.html";
                    return;
                }
                console.log("조회 에러:", xhr);
                $("#boardList").html("<div class='board-empty'>목록을 불러오지 못했습니다. 로그인 상태를 확인해 주세요.</div>");
            }
        );
    }

    // [함수 2] 화면 렌더링 전담 함수
    function renderBoardList(list) {
        let html = "";

        $("#boardTitle").text(selectedSocket + " 메인보드 (" + list.length + ")");

        if (!list || list.length === 0) {
            html = "<div class='board-empty'>이 소켓에 등록된 메인보드가 없습니다.</div>";
        } else {
            // series(칩셋: H110, B250 등)별로 묶는다.
            let groups = {};
            list.forEach(function (board) {
                let key = board.series || "기타";
                if (!groups[key]) {
                    groups[key] = [];
                }
                groups[key].push(board);
            });

            Object.keys(groups).sort().forEach(function (series) {
                html += "<section class='board-group'>";
                html += "<h3>" + esc(series) + "<span class='count'>" + groups[series].length + "개 모델</span></h3>";

                groups[series].forEach(function (board) {
                    let stockText = "";
                    let stockClass = "";

                    if (board.quantity === null) {
                        stockText = "재고 미등록";
                        stockClass = "stock-null";
                    } else if (board.quantity === 0) {
                        stockText = "품절";
                        stockClass = "stock-zero";
                    } else {
                        stockText = "재고 " + board.quantity + "개";
                        stockClass = "stock-ok";
                    }

                    html +=
                        "<div class='board-item'>"
                        + "<div class='board-model'>" + esc(board.modelName) + "</div>"
                        + "<div class='board-right'>"
                        + "<div class='" + stockClass + "'>" + stockText + "</div>"
                        + "<button type='button' class='stock-in-btn' data-model-id='" + board.modelId + "'>입고</button>"
                        + "</div>"
                        + "</div>";
                });

                html += "</section>";
            });
        }

        $("#boardList").html(html);

        // 방금 등록한 보드가 있으면 그 줄을 강조하고 화면을 거기로 옮긴다
        if (highlightId !== null) {
            const $item = $("#boardList .stock-in-btn[data-model-id='" + highlightId + "']").closest(".board-item");
            highlightId = null;
            if ($item.length > 0) {
                $item.addClass("board-new-item");
                $item[0].scrollIntoView({ block: "center" });
            }
        }
    }

    // 소켓 버튼 클릭 시 선택 표시를 바꾸고 목록을 다시 조회한다.
    function selectSocket(socket) {
        selectedSocket = socket;
        $(".socket-btn").removeClass("active")
            .filter("[data-socket='" + socket + "']").addClass("active");
        getBoardList();
    }

    $(".socket-btn").on("click", function () {
        selectSocket($(this).data("socket"));
    });

    // ===== 새 메인보드 등록 =====

    let picker = null;
    picker = createBoardPicker($("#newBoardPicker"), updateBoardPreview);

    function newBoardModel() {
        return $("#newBoardModel").val().trim();
    }

    // picker를 만드는 도중에도 한 번 불린다 (그때는 picker가 아직 null)
    function updateBoardPreview() {
        const text = picker ? picker.boardName(newBoardModel()) : "";
        $("#newBoardPreview").text(text || "-");
    }

    function closeBoardForm() {
        $("#newBoardModel").val("");
        picker.reset();
        $("#newBoardForm").hide();
    }

    // 등록된(또는 이미 있던) 보드의 소켓 목록으로 옮겨서 보여준다
    function showBoard(board) {
        highlightId = board.modelId;
        closeBoardForm();
        selectSocket(board.socket);
    }

    function handleSaveError(xhr) {
        if (xhr.status === 401 || xhr.status === 403) {
            alert("로그인이 필요합니다. 로그인해 주세요.");
            location.href = "/html/ss/login.html";
        } else if (xhr.responseJSON && xhr.responseJSON.message) {
            alert("등록에 실패했습니다.\n" + xhr.responseJSON.message);
        } else {
            alert("등록에 실패했습니다. (" + xhr.status + ")");
        }
    }

    $("#btnShowNewBoard").on("click", function () { $("#newBoardForm").toggle(); });
    $("#btnCancelBoard").on("click", closeBoardForm);
    $("#newBoardModel").on("input", updateBoardPreview);

    // 등록: 같은 이름이 이미 있는지 먼저 확인 → 없으면 저장
    $("#btnSaveBoard").on("click", function () {
        const body = picker.toRequest(newBoardModel());
        if (!body) return;   // 빠진 칸은 toRequest가 알려준다

        const $btn = $(this).prop("disabled", true);   // 두 번 눌러 중복 등록되는 걸 막는다

        $.ajax({ url: "/model/v1/getModelListByItemType?itemType=BOARD", type: "GET" })
            .then(function (boards) {
                const same = boards.find(function (b) {
                    return b.modelName.toLowerCase() === body.modelName.toLowerCase();
                });
                if (same) {
                    alert("[" + same.modelName + "]은(는) 이미 등록돼 있어요.");
                    return same;
                }
                return $.ajax({
                    url: "/model/v1/saveModel",
                    type: "POST",
                    contentType: "application/json",
                    data: JSON.stringify(body)
                });
            })
            .then(showBoard, handleSaveError)
            .always(function () { $btn.prop("disabled", false); });
    });

    // 입고 버튼: 수량을 묻고 입고 API를 호출한 뒤 목록을 새로 불러온다.
    $("#boardList").on("click", ".stock-in-btn", function () {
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
                getBoardList();   // 늘어난 재고 반영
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

    // 페이지 진입 시 기본 소켓(LGA1151) 목록을 불러온다.
    getBoardList();
});
