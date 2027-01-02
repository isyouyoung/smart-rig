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

    // 대시보드: 부품 입출고(기본 탭) + 판매 PC 개수(탭 옆 숫자) 불러오기 (페이지 열리자마자 1번)
    loadRecentHistory();
    loadPcStatusList();

    // 대시보드 탭 클릭: 부품 입출고 <-> 판매중 / 예약중 / 판매완료
    $(".dash-tab").on("click", function () {
        currentTab = $(this).data("tab");
        $(".dash-tab").removeClass("active");
        $(this).addClass("active");

        if (currentTab === "PARTS") {
            loadRecentHistory();
        } else {
            loadPcStatusList();   // 누를 때마다 새로 받아서 최신 상태로
        }
    });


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

    // 재고 관리 화면 이동 (관리자만)
    $("#btnStock").on("click", function () {
        location.href = "/html/stock.html";
    });

    // 자산 관리 화면 이동 (관리자만, 들어가서 비밀번호 한 번 더)
    $("#btnLedger").on("click", function () {
        location.href = "/html/ledger.html";
    });

    // 매입 등록 화면 이동 (관리자만)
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

// 지금 보고 있는 탭: PARTS(부품 입출고) / SALE / RESERVED / SOLD_OUT
let currentTab = "PARTS";

// 부품 입출고 한 번에 가져오는 줄 수 (처음 열 때, [더보기] 한 번 누를 때마다)
const PART_PAGE_SIZE = 15;

// 지금 목록 맨 아래에 있는 기록 번호. [더보기]는 이 번호 아래 기록을 가져온다
let lastPartHistoryId = null;

// 서버에서 최근 "부품" 입출고를 받아 목록을 처음부터 다시 그린다
// (판매 PC 조립/삭제 기록은 서버에서 빼고 보내준다. 판매 PC는 옆 탭에서 본다)
// 더 아래 기록은 [더보기]를 누를 때만 서버에 요청한다 -> loadMorePartHistory()
function loadRecentHistory() {

    const $ul = $("#recentHistory");

    $.ajax({
        url: "/inventory/v1/recent",
        type: "GET",
        data: { size: PART_PAGE_SIZE },
        dataType: "JSON"
    }).then(
        function (list) {

            // 응답이 오는 사이에 다른 탭으로 옮겼으면 그리지 않는다
            if (currentTab !== "PARTS") {
                return;
            }

            $ul.empty().scrollTop(0);
            lastPartHistoryId = null;

            if (list.length === 0) {
                $ul.append('<li class="recent-empty">아직 부품 입출고 기록이 없습니다.</li>');
                return;
            }

            appendPartLines(list);
        },
        function (xhr) {

            if (currentTab !== "PARTS") {
                return;
            }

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

// [더보기]: 지금 맨 아래 기록 다음부터 PART_PAGE_SIZE줄 더 가져와서 아래에 붙인다
// 목록 상자 안에서 스크롤해서 이어서 볼 수 있다 (상자 높이는 그대로)
function loadMorePartHistory($btn) {

    $btn.prop("disabled", true).text("불러오는 중...");

    $.ajax({
        url: "/inventory/v1/recent",
        type: "GET",
        data: { beforeId: lastPartHistoryId, size: PART_PAGE_SIZE },
        dataType: "JSON"
    }).then(
        function (list) {
            if (currentTab !== "PARTS") {
                return;
            }
            $btn.closest("li").remove();   // 예전 [더보기] 줄은 지우고, 붙인 뒤 맨 아래에 다시 단다
            appendPartLines(list);
        },
        function (xhr) {
            if (xhr.status === 401) {
                alert("로그인이 만료되었습니다. 다시 로그인해 주세요.");
                location.href = "/html/ss/login.html";
                return;
            }
            $btn.prop("disabled", false).text("더보기 (다시 시도)");
        }
    );
}

// 받은 줄들을 목록 아래에 붙이고, 맨 아래에 [더보기] 또는 "마지막 기록" 표시를 단다
// 받은 줄이 한 번에 가져오는 수보다 적으면 더 아래 기록이 없다는 뜻
function appendPartLines(list) {

    const $ul = $("#recentHistory");

    list.forEach(function (item) {
        $ul.append(makePartLine(item));
    });

    if (list.length > 0) {
        lastPartHistoryId = list[list.length - 1].historyId;
    }

    if (list.length < PART_PAGE_SIZE) {
        if (lastPartHistoryId !== null) {
            $ul.append('<li class="recent-empty recent-end">마지막 기록이에요.</li>');
        }
        return;
    }

    const $more = $('<button type="button" class="recent-more">더보기</button>');
    $more.on("click", function () {
        loadMorePartHistory($(this));
    });
    $ul.append($('<li class="recent-more-row">').append($more));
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

// ===== 대시보드: 판매중 / 예약중 / 판매완료 탭 =====

// 상태 -> 화면 글자, 뱃지 색(CSS 클래스)
const PC_STATUS_LABEL = { SALE: "판매중", RESERVED: "예약중", SOLD_OUT: "판매완료" };
const PC_STATUS_CLASS = { SALE: "recent-sale", RESERVED: "recent-reserved", SOLD_OUT: "recent-sold" };

// 탭 하나에 보여줄 최대 대수 (판매완료는 계속 쌓이니까)
const PC_TAB_LIMIT = 10;

// 판매 PC 전체를 받아서 탭 옆 숫자를 채우고, 지금 PC 탭이면 목록도 그린다
// 판매 목록 화면과 같은 API(GET /api/v1/pcs, 누구나 볼 수 있음)를 그대로 쓴다
function loadPcStatusList() {

    $.ajax({
        url: "/api/v1/pcs",
        type: "GET",
        dataType: "JSON"
    }).then(
        function (pcList) {

            // 탭 옆 숫자
            $(".dash-tab").each(function () {
                const tab = $(this).data("tab");
                if (tab === "PARTS") {
                    return;
                }
                const count = pcList.filter(function (pc) { return pc.status === tab; }).length;
                $(this).find(".tab-count").text(count);
            });

            if (currentTab !== "PARTS") {
                renderPcTab(pcList, currentTab);
            }
        },
        function (xhr) {
            if (currentTab !== "PARTS") {
                $("#recentHistory").empty().append(
                    '<li class="recent-empty">판매 PC를 불러오지 못했습니다. (' + xhr.status + ')</li>');
            }
        }
    );
}

// 상태 하나의 PC 목록 그리기
// 판매완료: 판매완료로 바꾼 날(upd_dt) 최신순 / 판매중·예약중: 등록일(reg_dt) 최신순
function renderPcTab(pcList, status) {

    const $ul = $("#recentHistory").empty();
    const isSold = status === "SOLD_OUT";
    const dateOf = function (pc) { return (isSold ? pc.updDt : pc.regDt) || ""; };

    const list = pcList
        .filter(function (pc) { return pc.status === status; })
        .sort(function (a, b) { return dateOf(b).localeCompare(dateOf(a)); });   // "2026-12-09T.." 글자 비교 = 날짜 비교

    if (list.length === 0) {
        $ul.append($('<li class="recent-empty">').text(PC_STATUS_LABEL[status] + "인 PC가 없습니다."));
        return;
    }

    list.slice(0, PC_TAB_LIMIT).forEach(function (pc) {
        $ul.append(makePcStatusLine(pc, isSold));
    });

    if (list.length > PC_TAB_LIMIT) {
        $ul.append(
            $('<li class="recent-empty">')
                .text("외 " + (list.length - PC_TAB_LIMIT) + "대 더 있어요. 전체는 [판매 목록]에서 볼 수 있어요.")
        );
    }
}

// PC 1대 줄: [판매완료] 삼성 i7 사무용 PC ...... 136,000원  판매 12/08 17:46
// 누르면 판매 목록 화면으로 간다
function makePcStatusLine(pc, isSold) {

    const $row = $('<button type="button" class="recent-row recent-pc-link" title="판매 목록에서 보기">')
        .on("click", function () {
            location.href = "/html/pc.html";
        });

    $row.append(
        $('<span class="recent-type">')
            .addClass(PC_STATUS_CLASS[pc.status])
            .text(PC_STATUS_LABEL[pc.status] || pc.status)
    );
    $row.append($('<span class="recent-name">').text(pc.name));
    $row.append($('<span class="recent-qty">').text(pc.price.toLocaleString("ko-KR") + "원"));
    $row.append(
        $('<span class="recent-time">')
            .text((isSold ? "판매 " : "등록 ") + formatDateTime(isSold ? pc.updDt : pc.regDt))
    );

    return $("<li>").append($('<div class="recent-line">').append($row));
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

// ===== 재고 부족 알림 =====
// 부품 하나하나가 아니라 "종류별 합계"로 본다. (삼성 SSD가 없어도 다른 SSD가 있으면 PC는 만들 수 있으니까)
// PC 만들 때마다 꼭 들어가는 것만 넣었다. CPU·메인보드·그래픽카드는 들어오는 대로 쓰는 거라 뺐다.
//   min        : 합계가 이 숫자 "이하"면 알림  <- 기준을 바꾸고 싶으면 이 숫자만 고치면 된다
//   generation : 램 규격 (고철 램은 generation이 '고철'이라 자동으로 빠진다)
const LOW_STOCK_RULES = [
    { label: "SSD",     itemType: "SSD",   min: 2, page: "/html/ssd.html" },
    { label: "파워",    itemType: "POWER", min: 2, page: "/html/power.html" },
    { label: "케이스",  itemType: "CASE",  min: 2, page: "/html/case.html" },
    { label: "DDR3 램", itemType: "RAM", generation: "DDR3", min: 4, page: "/html/ram.html" },
    { label: "DDR4 램", itemType: "RAM", generation: "DDR4", min: 4, page: "/html/ram.html" }
];

// 종류별로 재고를 더해서 기준 이하인 것만 보여준다. 부족한 게 없으면 칸 자체를 숨긴다
function renderLowStock(list) {

    const $list = $("#lowStockList").empty();

    LOW_STOCK_RULES.forEach(function (rule) {

        const total = list.filter(function (p) {
            return p.itemType === rule.itemType
                && (!rule.generation || p.generation === rule.generation);
        }).reduce(function (sum, p) { return sum + (p.stock || 0); }, 0);

        if (total > rule.min) {
            return;
        }

        $list.append($("<a>")
            .attr("href", rule.page)
            .attr("title", "합계 " + rule.min + "개 이하면 알림")
            .addClass("low-stock-item")
            .toggleClass("low-stock-none", total === 0)
            .text(rule.label + (total === 0 ? " 없음" : " " + total + "개 남음")));
    });

    $("#lowStock").toggle($list.children().length > 0);
}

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
            renderLowStock(list);   // 같은 목록으로 재고 부족 알림도 같이 그린다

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
