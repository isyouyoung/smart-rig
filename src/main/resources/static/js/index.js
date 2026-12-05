$(document).ready(function () {

    // ===== 관리자 확인 =====
    // 관리자 전용 버튼은 HTML에서 처음부터 잠겨 있고(disabled), 관리자인 게 확인되면 여기서 풀어준다.
    // (반대로 하면 확인하는 동안 잠깐 눌릴 수 있어서 "기본 잠금"으로 했다)
    // ※ 화면 잠금은 실수 방지용이고, 진짜로 막는 건 서버(SecurityConfig)다.
    $.ajax({
        url: "/login/v1/loginInfo",
        type: "POST",
        dataType: "JSON"
    }).done(function (res) {
        const roles = (res && res.data && res.data.roles) ? res.data.roles.split(",") : [];
        if (roles.indexOf("ROLE_ADMIN") !== -1) {
            $(".admin-only").prop("disabled", false).removeClass("locked").removeAttr("title");
            return;
        }
        showGuestMode();
    }).fail(function () {
        // 로그인 안 했거나 토큰 만료 -> 손님 화면
        showGuestMode();
    });

    // 손님 화면: 잠긴 버튼에 안내 문구, 관리자 로그인 버튼 보이기, 토큰 시간 숨기기
    function showGuestMode() {
        $(".admin-only").attr("title", "관리자 전용입니다");
        $("#btnAdminLogin").show();
        $("#tokenTime").hide();
    }

    $("#btnAdminLogin").on("click", function () {
        location.href = "/html/ss/login.html";
    });

    // 로그인 남은 시간 표시 (임시로 5분만 카운트하는 하드코딩임)
    let remainTime = 300;

    function updateTokenTime() {

        let min = Math.floor(remainTime / 60);
        let sec = remainTime % 60;

        $("#tokenTime").text(
            "토큰 남은 시간 : "
            + min + "분 "
            + sec + "초"
        );

    }

    updateTokenTime();

    let tokenTimer = setInterval(function () {

        remainTime--;

        updateTokenTime();

        if (remainTime <= 0) {

            clearInterval(tokenTimer);

            $("#tokenTime").text(
                "토큰 시간이 만료되었습니다."
            );

            return;

        }

    }, 1000);


    // 대시보드 최근 입출고 불러오기 (페이지 열리자마자 1번)
    loadRecentHistory();


    // 재고 조회 버튼
    $("#btnSearchStock").on("click", function () {

        console.log("조회 버튼 클릭");

        let modelId = $("#modelId").val();


        // Model ID 입력 여부 확인 (빈칸 시 안내 메시지 출력)
        if (modelId === "") {

            alert("Model ID를 입력하세요.");

            $("#modelId").focus();

            return;
        }

        console.log("입력한 Model ID : " + modelId);


        $.ajax({

            url: "/stock/v1/getStockByModelId",
            type: "GET",
            data: {
                modelId: modelId
            },
            dataType: "JSON"

        }).then(
            function (json) {

                console.log(json);

                $("#stockQuantity").text(
                    "수량 : " + json.quantity
                );

                $.ajax({

                    url: "/model/v1/getModelById",
                    type: "GET",
                    data: {
                        modelId: json.modelId
                    },
                    dataType: "JSON"

                }).then(
                    function (model) {

                        console.log(model);

                        $("#stockModel").text(
                            "Model : " + model.modelName
                        );

                    },

                    function (xhr) {

                        console.log(xhr);

                        $("#stockModel").text(
                            "Model : (모델명 조회 실패)"
                        );

                    }
                );

            },
            function (xhr) {

                // 401/403: 로그인 안 됨 또는 만료 -> 서버가 JSON을 안 줘서 responseJSON이 undefined
                if (xhr.status === 401 || xhr.status === 403) {
                    alert("로그인이 필요합니다. 로그인해 주세요.");

                    // alert는 확인을 누를 때까지 다음 줄로 안 넘어간다 -> 확인 누르면 로그인 창으로 이동
                    location.href = "/html/ss/login.html";
                    return;
                }
                // 서버가 에러 메시지를 JSON으로 준 경우 (예: 없는 Model ID)
                else if (xhr.responseJSON && xhr.responseJSON.message) {
                    alert(xhr.responseJSON.message);
                }
                // 그 밖의 실패 (서버 꺼짐 등)
                else {
                    alert("조회에 실패했습니다. (" + xhr.status + ")");
                }

                $("#stockModel").text("");
                $("#stockQuantity").text("");

            });

    });

    // Enter 키를 누르면 조회 버튼 클릭
    $("#modelId").on("keydown", function (event) {

        if (event.key === "Enter") {

            $("#btnSearchStock").click();

        }

    });

    // 메인 화면 이동
    $("#btnHome").on("click", function () {

        // 예전 페이지(/html/index.html)가 아니라 지금 메인으로
        location.href = "/index.html";

    });

    // CPU 화면 이동
    $("#btnCpu").on("click", function () {

        location.href = "/html/cpu.html";

    });

    // 판매 PC 화면 이동
    $("#btnSalePc").on("click", function () {

        location.href = "/html/pc.html";

    });

    $("#btnBuy").on("click", function () {
        location.href = "/html/buy.html";
    });

    $("#btnPrice").on("click", function () {
        location.href = "/html/price.html";
    });

    // 매입부품 등록 화면 이동 (관리자만)
    $("#btnStockIn").on("click", function () {
        location.href = "/html/stockin.html";
    });

    // 메인보드 화면 이동
    $("#btnMainBoard").on("click", function () {
        location.href = "/html/board.html";
    });

    // 램 화면 이동
    $("#btnRam").on("click", function () {
        location.href = "/html/ram.html";
    });

    // SSD 화면 이동
    $("#btnSsd").on("click", function () {
        location.href = "/html/ssd.html";
    });

    // HDD 화면 이동
    $("#btnHdd").on("click", function () {
        location.href = "/html/hdd.html";
    });

    // 파워 화면 이동
    $("#btnPower").on("click", function () {
        location.href = "/html/power.html";
    });

    // 케이스 화면 이동
    $("#btnCase").on("click", function () {
        location.href = "/html/case.html";
    });

    // 그래픽카드 화면 이동
    $("#btnVga").on("click", function () {
        location.href = "/html/vga.html";
    });

    // 모니터 화면 이동
    $("#btnMonitor").on("click", function () {
        location.href = "/html/monitor.html";
    });

    // 키보드·마우스·스피커는 주변기기 화면 하나에서 본다 (?type= 으로 처음 선택할 종류 전달)
    $("#btnKeyboard").on("click", function () {
        location.href = "/html/peripheral.html?type=KEYBOARD";
    });

    $("#btnMouse").on("click", function () {
        location.href = "/html/peripheral.html?type=MOUSE";
    });

    $("#btnSpeaker").on("click", function () {
        location.href = "/html/peripheral.html?type=SPEAKER";
    });

});

// ===== 대시보드: 최근 입출고 =====

// 서버에서 최근 입출고 10줄을 받아 목록을 그린다 (PC 조립은 1대 = 1줄, 클릭하면 부품 펼침)
function loadRecentHistory() {

    const $ul = $("#recentHistory");

    $.ajax({
        url: "/inventory/v1/recent",
        type: "GET",
        dataType: "JSON"
    }).then(
        function (list) {

            $ul.empty();

            if (list.length === 0) {
                $ul.append('<li class="recent-empty">아직 입출고 기록이 없습니다.</li>');
                return;
            }

            list.forEach(function (item) {
                if (item.kind === "PART") {
                    $ul.append(makePartLine(item));
                } else {
                    $ul.append(makePcLine(item));
                }
            });
        },
        function (xhr) {

            // 페이지가 열리자마자 alert가 뜨면 귀찮으니까 카드 안에 글자로만 안내한다
            $ul.empty();

            if (xhr.status === 401 || xhr.status === 403) {
                $ul.append('<li class="recent-empty">로그인하면 볼 수 있어요.</li>');
            } else {
                $ul.append('<li class="recent-empty">불러오지 못했습니다. (' + xhr.status + ')</li>');
            }
        }
    );
}

// 부품 1건 줄: [입고] 부품이름 ...... +1  11/29 22:13
function makePartLine(h) {

    const isIn = h.changeType === "IN";

    const $row = $('<div class="recent-row">');

    // 입고/출고 표시 (색은 CSS에서 recent-in / recent-out 으로 구분)
    $row.append(
        $('<span class="recent-type">')
            .addClass(isIn ? "recent-in" : "recent-out")
            .text(isIn ? "입고" : "출고")
    );

    // 부품 이름은 .text()로 넣는다 (이름에 < > 같은 문자가 있어도 안전)
    $row.append($('<span class="recent-name">').text(h.modelName));
    $row.append($('<span class="recent-qty">').text((isIn ? "+" : "-") + h.quantity));
    $row.append($('<span class="recent-time">').text(formatDateTime(h.regDt)));

    const $li = $("<li>").append(
        $('<div class="recent-line">').append($row).append(
            makeDeleteButton([h.historyId],
                "이 기록을 지울까요?\n\n[" + (isIn ? "입고" : "출고") + "] "
                + h.modelName + " " + (isIn ? "+" : "-") + h.quantity)
        )
    );
    return $li;
}

// PC 1대 줄: [판매중] 완본체 제작 · i5-2500 사무용 PC ▸ 부품 6개  11/29 22:13
// 클릭하면 아래에 부품 목록이 펼쳐진다
function makePcLine(item) {

    const isBuild = item.kind === "PC_BUILD";
    const pcLabel = item.pcName ? item.pcName : ("판매 PC #" + item.pcId);

    // 뱃지: 조립 줄은 PC의 "지금" 상태, 삭제 줄은 "복구"
    let badgeText;
    let badgeClass;
    if (!isBuild) {
        badgeText = "복구";
        badgeClass = "recent-in";
    } else if (item.pcStatus === "SALE") {
        badgeText = "판매중";
        badgeClass = "recent-sale";
    } else if (item.pcStatus === "SOLD_OUT") {
        badgeText = "판매완료";
        badgeClass = "recent-sold";
    } else {
        badgeText = "삭제됨";
        badgeClass = "recent-sold";
    }

    // 줄 전체를 버튼으로 (키보드 Tab + Enter로도 펼칠 수 있게)
    const $row = $('<button type="button" class="recent-row recent-toggle" aria-expanded="false">');

    $row.append($('<span class="recent-type">').addClass(badgeClass).text(badgeText));
    $row.append(
        $('<span class="recent-name">')
            .text((isBuild ? "완본체 제작 · " : "PC 삭제 · ") + pcLabel)
    );
    $row.append(
        $('<span class="recent-qty recent-count">')
            .text("▸ 부품 " + item.parts.length + "개")
    );
    $row.append($('<span class="recent-time">').text(formatDateTime(item.regDt)));

    // 펼쳐질 부품 목록 (처음엔 숨김)
    const $parts = $('<ul class="recent-parts">').hide();
    const sign = isBuild ? "-" : "+";

    item.parts.forEach(function (p) {
        $parts.append(
            $("<li>")
                .append($('<span class="recent-name">').text(p.modelName))
                .append($('<span class="recent-qty">').text(sign + p.quantity))
        );
    });

    $row.on("click", function () {
        const open = $row.attr("aria-expanded") === "true";
        $row.attr("aria-expanded", open ? "false" : "true");
        $row.find(".recent-count").text((open ? "▸" : "▾") + " 부품 " + item.parts.length + "개");
        $parts.slideToggle(150);
    });

    const ids = item.parts.map(function (p) { return p.historyId; });
    const what = (isBuild ? "완본체 제작 · " : "PC 삭제 · ") + pcLabel;

    return $('<li class="recent-pc">')
        .append(
            $('<div class="recent-line">').append($row).append(
                makeDeleteButton(ids,
                    "이 줄의 기록 " + ids.length + "건을 지울까요?\n\n" + what
                    + (isBuild ? "\n\n(판매 목록의 PC는 그대로 남아요)" : ""))
            )
        )
        .append($parts);
}

// 줄 오른쪽 ✕ 버튼: 입출고 기록 삭제
// 이 목록은 관리자만 불러올 수 있어서(서버가 막음) 목록이 보이면 관리자다
function makeDeleteButton(historyIds, question) {

    return $('<button type="button" class="recent-del" title="기록 삭제">✕</button>')
        .on("click", function () {

            // 기록만 지워지고 재고는 그대로라는 걸 꼭 알려준다
            if (!confirm(question + "\n\n※ 기록만 지워지고, 재고 수량은 바뀌지 않아요.")) {
                return;
            }

            const $btn = $(this).prop("disabled", true);

            $.ajax({
                url: "/inventory/v1/deleteHistory",
                type: "POST",
                contentType: "application/json",
                data: JSON.stringify({ historyIds: historyIds }),
                dataType: "JSON"
            }).then(
                function () {
                    loadRecentHistory();   // 목록 다시 그리기
                },
                function (xhr) {
                    $btn.prop("disabled", false);

                    if (xhr.status === 401 || xhr.status === 403) {
                        alert("관리자만 지울 수 있어요. 로그인해 주세요.");
                        location.href = "/html/ss/login.html";
                    } else if (xhr.responseJSON && xhr.responseJSON.message) {
                        alert(xhr.responseJSON.message);
                    } else {
                        alert("삭제하지 못했습니다. (" + xhr.status + ")");
                    }
                }
            );
        });
}

// "2026-11-29T22:13:52" -> "11/29 22:13"
function formatDateTime(text) {

    if (!text) {
        return "";
    }

    const date = text.substring(5, 10).replace("-", "/");  // 11-29 -> 11/29
    const time = text.substring(11, 16);                    // 22:13

    return date + " " + time;
}
