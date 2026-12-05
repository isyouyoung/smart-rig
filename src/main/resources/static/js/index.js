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
        const data = (res && res.data) ? res.data : {};
        const roles = data.roles ? data.roles.split(",") : [];

        // 로그인했으면(관리자든 아니든) 토큰 남은 시간 + 로그아웃 버튼
        if (data.userId) {
            showLoggedIn();
        } else {
            $("#btnAdminLogin").show();
        }

        if (roles.indexOf("ROLE_ADMIN") !== -1) {
            $(".admin-only").prop("disabled", false).removeClass("locked").removeAttr("title");
            loadAllParts();   // 재고 빠른 조회용 부품 목록 (관리자만 받을 수 있다)
            return;
        }
        showGuestMode();
    }).fail(function () {
        // 로그인 안 했거나 토큰 만료 -> 손님 화면
        $("#btnAdminLogin").show();
        showGuestMode();
    });

    // 손님 화면: 잠긴 버튼에 안내 문구
    function showGuestMode() {
        $(".admin-only").attr("title", "관리자 전용입니다");
    }

    $("#btnAdminLogin").on("click", function () {
        location.href = "/html/ss/login.html";
    });

    // 로그아웃: 서버(SecurityConfig의 /logout)가 토큰 쿠키 2개를 지워준다 -> 메인 새로고침
    $("#btnLogout").on("click", function () {
        $.ajax({
            url: "/logout",
            type: "POST"
        }).then(
            function () {
                location.href = "/index.html";
            },
            function (xhr) {
                alert("로그아웃하지 못했습니다. (" + xhr.status + ")");
            }
        );
    });

    // 대시보드 최근 입출고 불러오기 (페이지 열리자마자 1번)
    loadRecentHistory();


    // 재고 빠른 조회: 입력할 때마다 바로 검색 (버튼, Enter 필요 없음)
    $("#stockSearch").on("input", function () {
        renderStockSearch($(this).val());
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

// ===== 로그인 상태: 진짜 토큰 남은 시간 =====

// 로그인한 사람에게: 로그아웃 버튼 보이고, 서버에 토큰 남은 시간 물어봐서 카운트다운
function showLoggedIn() {

    $("#btnLogout").show();

    $.ajax({
        url: "/login/v1/tokenInfo",
        type: "POST",
        dataType: "JSON"
    }).then(
        function (res) {
            const remainSec = (res && res.data) ? res.data.remainSec : 0;
            startTokenTimer(remainSec);
        },
        function () {
            $("#tokenTime").text("토큰 시간을 확인하지 못했어요");
        }
    );
}

// 남은 초로 카운트다운
// 1초씩 빼지 않고 "끝나는 시각"을 정해두고 매번 다시 계산한다
// -> 다른 탭 보다가 와도(브라우저가 타이머를 늦게 돌려도) 시간이 밀리지 않는다
function startTokenTimer(remainSec) {

    const endAt = Date.now() + remainSec * 1000;
    let timer = null;

    function tick() {

        const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));

        if (left <= 0) {
            clearInterval(timer);
            $("#tokenTime").text("로그인 시간이 끝났어요").addClass("token-expired");
            $("#btnLogout").hide();
            $("#btnAdminLogin").text("다시 로그인").show();
            return;
        }

        const min = Math.floor(left / 60);
        const sec = left % 60;

        $("#tokenTime")
            .text("토큰 남은 시간 : " + min + "분 " + (sec < 10 ? "0" : "") + sec + "초")
            .toggleClass("token-warn", left <= 60);   // 1분 이하면 주황색
    }

    tick();
    timer = setInterval(tick, 1000);
}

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
            unlockDashHeight($ul.closest(".dash-card"));   // 다시 그릴 땐 펼친 것도 없으니 고정 풀기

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
        const $card = $row.closest(".dash-card");

        // 펼치기 직전: 대시보드 카드 높이를 지금 높이 그대로 고정한다
        // -> 카드가 길어지지 않고 목록 안에서 스크롤된다 (오른쪽 부품 버튼도 안 늘어남)
        if (!open && !$card.hasClass("height-locked")) {
            $card.css("height", $card.height() + "px").addClass("height-locked");
        }

        $row.attr("aria-expanded", open ? "false" : "true");
        $row.find(".recent-count").text((open ? "▸" : "▾") + " 부품 " + item.parts.length + "개");

        $parts.slideToggle(150, function () {
            if (!open) {
                // 펼친 부품 목록이 안 보이면 거기까지 목록을 스크롤
                this.scrollIntoView({ block: "nearest", behavior: "smooth" });
                return;
            }
            // 전부 접혔으면 고정 풀기 (원래대로 양쪽 높이 맞추기)
            if ($card.find('.recent-toggle[aria-expanded="true"]').length === 0) {
                unlockDashHeight($card);
            }
        });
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

// 대시보드 카드 높이 고정 풀기
function unlockDashHeight($card) {
    $card.css("height", "").removeClass("height-locked");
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

// ===== 재고 빠른 조회 =====

// 부품 종류 -> 화면에 보일 이름
const PART_TYPE_LABEL = {
    CPU: "CPU", BOARD: "메인보드", RAM: "램", SSD: "SSD", HDD: "HDD",
    VGA: "그래픽", POWER: "파워", CASE: "케이스", MONITOR: "모니터",
    KEYBOARD: "키보드", MOUSE: "마우스", SPEAKER: "스피커"
};

// 결과는 최대 이만큼만 그린다 (너무 많으면 화면이 길어지니까)
const STOCK_SEARCH_LIMIT = 30;

// 모든 부품 + 재고 (처음 한 번만 서버에서 받아두고, 검색은 브라우저에서 바로 한다)
let allParts = [];

// 판매 PC 등록에서 쓰는 API를 그대로 재사용한다 (부품 전체 + 재고, 관리자만)
function loadAllParts() {

    $("#stockSearchInfo").text("부품 목록 불러오는 중...");

    $.ajax({
        url: "/api/v1/pcs/part-options",
        type: "GET",
        dataType: "JSON"
    }).then(
        function (list) {
            allParts = list.map(function (p) {
                return {
                    type: p.itemType,
                    name: p.modelName,
                    stock: p.stock || 0,
                    // 검색할 글자: 종류 + 제조사 + 시리즈 + 이름 (소문자, 공백 제거 안 함)
                    key: [PART_TYPE_LABEL[p.itemType] || p.itemType, p.itemType,
                          p.manufacturer, p.series, p.modelName]
                        .filter(Boolean).join(" ").toLowerCase()
                };
            });
            $("#stockSearchInfo").text("부품 " + allParts.length + "개 · 이름 일부만 입력해도 돼요");

            // 불러오는 동안 이미 입력했으면 바로 검색
            renderStockSearch($("#stockSearch").val());
        },
        function (xhr) {
            $("#stockSearchInfo").text("부품 목록을 불러오지 못했습니다. (" + xhr.status + ")");
        }
    );
}

// 검색어를 띄어쓰기로 나눠서, 모든 단어가 들어 있는 부품만 보여준다
// 예: "ddr4 8" -> "ddr4"도 있고 "8"도 있는 부품
function renderStockSearch(text) {

    const $ul = $("#stockResult").empty();
    const words = (text || "").toLowerCase().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
        return;
    }

    const matched = allParts.filter(function (p) {
        return words.every(function (w) { return p.key.indexOf(w) !== -1; });
    });

    // 재고 있는 것 먼저, 그다음 이름순
    matched.sort(function (a, b) {
        if ((a.stock > 0) !== (b.stock > 0)) {
            return a.stock > 0 ? -1 : 1;
        }
        return a.name.localeCompare(b.name, "ko");
    });

    if (matched.length === 0) {
        $ul.append('<li class="lookup-empty">찾는 부품이 없어요.</li>');
        return;
    }

    matched.slice(0, STOCK_SEARCH_LIMIT).forEach(function (p) {
        $ul.append(
            $("<li>")
                .toggleClass("lookup-zero", p.stock === 0)
                .append($('<span class="lookup-type">').text(PART_TYPE_LABEL[p.type] || p.type))
                .append($('<span class="lookup-name">').text(p.name))
                .append($('<span class="lookup-stock">').text("재고 " + p.stock + "개"))
        );
    });

    if (matched.length > STOCK_SEARCH_LIMIT) {
        $ul.append(
            $('<li class="lookup-empty">')
                .text("외 " + (matched.length - STOCK_SEARCH_LIMIT) + "개 더 있어요. 검색어를 더 넣어보세요.")
        );
    }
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
