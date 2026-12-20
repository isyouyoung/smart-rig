// 메인보드 등록용 선택 칸 (공용)
// 매입부품 등록(stockin.html)과 메인보드 재고(board.html)가 같이 쓴다.
//
// 제조사 버튼 → 세대 버튼 → 그 세대의 칩셋 버튼 순서로 고르고, 소켓은 세대를 따라 자동으로 정해진다.
// 버튼에 없는 제조사·칩셋은 입력칸에 직접 쓰면 된다.
//
// 회사나 칩셋을 추가하고 싶으면 아래 목록 2개만 고치면 두 화면에 같이 반영된다.

const BOARD_MAKERS = ["ASUS", "Gigabyte", "MSI", "ASRock", "ECS", "Biostar", "Foxconn", "Intel"];

const BOARD_GENERATIONS = [
    { label: "인텔 2·3세대", socket: "LGA1155",
      chipsets: ["H61", "B65", "Q65", "H67", "P67", "Q67", "Z68", "B75", "Q75", "H77", "Q77", "Z75", "Z77"] },
    { label: "인텔 4·5세대", socket: "LGA1150",
      chipsets: ["H81", "B85", "Q85", "H87", "Q87", "Z87", "H97", "Z97"] },
    { label: "인텔 6·7세대", socket: "LGA1151",
      chipsets: ["H110", "B150", "Q150", "H170", "Q170", "Z170", "B250", "Q250", "H270", "Q270", "Z270"] },
    { label: "인텔 8·9세대", socket: "LGA1151-v2",
      chipsets: ["H310", "B360", "B365", "H370", "Q370", "Z370", "Z390"] },
    { label: "인텔 10·11세대", socket: "LGA1200",
      chipsets: ["H410", "B460", "H470", "Q470", "Z490", "H510", "B560", "H570", "Q570", "Z590"] },
    { label: "인텔 12~14세대", socket: "LGA1700",
      chipsets: ["H610", "B660", "H670", "Q670", "Z690", "B760", "H770", "Z790"] },
    { label: "AMD AM4", socket: "AM4",
      chipsets: ["A320", "B350", "X370", "B450", "X470", "A520", "B550", "X570"] },
    { label: "AMD AM5", socket: "AM5",
      chipsets: ["A620", "B650", "B650E", "X670", "X670E", "B840", "B850", "X870", "X870E"] }
];

// $box 안에 선택 칸을 그리고, 값을 꺼내 쓸 수 있는 객체를 돌려준다.
// onChange: 뭔가 고를 때마다 불린다 (저장될 이름 미리보기 갱신용)
function createBoardPicker($box, onChange) {

    let selectedGen = null;   // BOARD_GENERATIONS 중 하나

    $box.addClass("board-picker").html(
        '<div class="bp-row">'
        + '<label class="bp-label">제조사 <input type="text" class="bp-maker" maxlength="50" placeholder="아래에서 고르거나 직접 입력"></label>'
        + '<div class="bp-chips bp-maker-chips"></div>'
        + '</div>'
        + '<div class="bp-row">'
        + '<span class="bp-label">세대</span>'
        + '<div class="bp-chips bp-gen-chips"></div>'
        + '</div>'
        + '<div class="bp-row">'
        + '<label class="bp-label">칩셋 <input type="text" class="bp-chipset" maxlength="50" placeholder="아래에서 고르거나 직접 입력"></label>'
        + '<div class="bp-chips bp-chipset-chips"></div>'
        + '</div>'
        + '<p class="bp-socket">소켓: <strong></strong></p>'
    );

    const $maker = $box.find(".bp-maker");
    const $chipset = $box.find(".bp-chipset");

    function chip(text) {
        return $('<button type="button" class="bp-chip">').text(text).data("value", text);
    }

    BOARD_MAKERS.forEach(function (m) {
        $box.find(".bp-maker-chips").append(chip(m));
    });
    BOARD_GENERATIONS.forEach(function (g) {
        $box.find(".bp-gen-chips").append(chip(g.label).data("gen", g));
    });

    // 입력값: 칩셋은 대문자로 맞춘다 (h81 -> H81)
    function maker() { return $maker.val().trim(); }
    function chipset() { return $chipset.val().trim().toUpperCase(); }

    // 고른 세대의 칩셋 버튼만 그린다
    function renderChipsets() {
        const $chips = $box.find(".bp-chipset-chips").empty();
        if (!selectedGen) {
            $chips.append('<span class="bp-hint">세대를 먼저 고르면 칩셋이 나와요.</span>');
            return;
        }
        selectedGen.chipsets.forEach(function (c) { $chips.append(chip(c)); });
    }

    // 지금 값에 맞춰 버튼 선택 표시와 소켓 글자를 갱신
    function refresh() {
        const makerText = maker().toLowerCase();
        $box.find(".bp-maker-chips .bp-chip").each(function () {
            $(this).toggleClass("active", $(this).data("value").toLowerCase() === makerText);
        });
        $box.find(".bp-gen-chips .bp-chip").each(function () {
            $(this).toggleClass("active", $(this).data("gen") === selectedGen);
        });
        $box.find(".bp-chipset-chips .bp-chip").each(function () {
            $(this).toggleClass("active", $(this).data("value") === chipset());
        });
        $box.find(".bp-socket strong").text(selectedGen ? selectedGen.socket + " (자동)" : "세대를 고르면 자동으로 정해져요");
        if (onChange) onChange();
    }

    function selectGen(gen) {
        selectedGen = gen;
        renderChipsets();
    }

    $box.on("click", ".bp-maker-chips .bp-chip", function () {
        $maker.val($(this).data("value"));
        refresh();
    });

    $box.on("click", ".bp-gen-chips .bp-chip", function () {
        const gen = $(this).data("gen");
        if (gen !== selectedGen) {
            $chipset.val("");   // 다른 세대 칩셋이 남아 있으면 소켓과 안 맞으니 비운다
            selectGen(gen);
        }
        refresh();
    });

    $box.on("click", ".bp-chipset-chips .bp-chip", function () {
        $chipset.val($(this).data("value"));
        refresh();
    });

    $maker.on("input", refresh);

    // 칩셋을 직접 쳤는데 아는 칩셋이면 세대(소켓)도 맞춰 준다
    $chipset.on("input", function () {
        const gen = BOARD_GENERATIONS.find(function (g) { return g.chipsets.indexOf(chipset()) !== -1; });
        if (gen && gen !== selectedGen) selectGen(gen);
        refresh();
    });

    function reset() {
        $maker.val("");
        $chipset.val("");
        selectGen(null);
        refresh();
    }

    // 저장될 이름 = "제조사 + 모델명"
    function boardName(model) {
        return (maker() && model) ? maker() + " " + model : "";
    }

    // 저장 API(/model/v1/saveModel)에 보낼 값. 빠진 게 있으면 알려주고 null
    function toRequest(model) {
        const missing = [];
        if (!maker()) missing.push("제조사");
        if (!selectedGen) missing.push("세대");
        if (!chipset()) missing.push("칩셋");
        if (!model) missing.push("모델명");
        if (missing.length > 0) {
            alert("아직 안 고른 칸이 있어요: " + missing.join(", "));
            return null;
        }
        return {
            itemType: "BOARD", manufacturer: maker(), series: chipset(),
            generation: null, socket: selectedGen.socket,
            modelName: boardName(model), modelNumber: model
        };
    }

    reset();

    return { reset: reset, boardName: boardName, toRequest: toRequest };
}
