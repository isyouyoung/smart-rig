// 지금 수정 중인 PC 번호 (null이면 새로 등록하는 중)
let editingPcId = null;

// 페이지가 다 그려지면 실행
$(function () {
    loadPcList();

    // + PC 등록 버튼: 입력 칸 펼치기/접기
    $("#btnShowPcForm").on("click", function () {
        // 수정 중이었다면 등록 모드로 되돌리고 새로 연다
        if (editingPcId !== null) {
            resetPcForm();
            $("#pcForm").show();
        } else {
            $("#pcForm").toggle();
        }
        $("#pcName").focus();
    });

    // 취소 버튼
    $("#btnCancelPc").on("click", resetPcForm);

    // 저장 버튼
    $("#btnSavePc").on("click", savePc);

    // 수정 버튼 (표는 다시 그려지니까 위임 방식으로 연결)
    $("#pcList").on("click", ".pc-edit-btn", function () {
        startEditPc($(this).data("pc"));
    });
});

// 입력 칸 비우고 접기 (등록 모드로 복귀)
function resetPcForm() {
    editingPcId = null;
    $("#pcFormTitle").text("PC 등록");
    $("#pcName").val("");
    $("#pcSpecs").val("");
    $("#pcPrice").val("");
    $("#pcStatus").val("SALE");
    $("#pcForm").hide();
}

// 수정 시작: 선택한 PC 내용을 폼에 채우고 펼친다
function startEditPc(pc) {
    editingPcId = pc.pcId;
    $("#pcFormTitle").text("PC 수정");
    $("#pcName").val(pc.name);
    $("#pcSpecs").val(pc.specs);
    $("#pcPrice").val(pc.price);
    $("#pcStatus").val(pc.status);
    $("#pcForm").show();
    $("#pcName").focus();
}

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
        alert("스펙을 입력해 주세요.");
        $("#pcSpecs").focus();
        return;
    }

    if (priceText === "" || !Number.isInteger(Number(priceText)) || Number(priceText) < 0) {
        alert("가격을 0원 이상의 숫자로 입력해 주세요.");
        $("#pcPrice").focus();
        return;
    }

    const isEdit = editingPcId !== null;

    // 저장하는 동안 버튼을 잠가서 두 번 눌러 중복 저장되는 걸 막는다.
    $("#btnSavePc").prop("disabled", true);

    $.ajax({
        url: isEdit ? "/api/v1/pcs/" + editingPcId : "/api/v1/pcs",
        type: isEdit ? "PUT" : "POST",
        contentType: "application/json",
        data: JSON.stringify({
            name: name,
            specs: specs,
            price: Number(priceText),
            status: $("#pcStatus").val()
        }),
        success: function () {
            resetPcForm();
            loadPcList();   // 표 새로고침
        },
        error: function (xhr) {
            if (xhr.status === 401 || xhr.status === 403) {
                alert("로그인이 필요합니다. 로그인해 주세요.");
                // 확인(또는 Enter)을 누르면 로그인 창으로 이동
                location.href = "/html/ss/login.html";
            } else if (xhr.responseJSON && xhr.responseJSON.message) {
                alert(xhr.responseJSON.message);
            } else {
                alert("저장에 실패했습니다. (" + xhr.status + ")");
            }
        },
        complete: function () {
            $("#btnSavePc").prop("disabled", false);
        }
    });
}

// API에서 PC 목록 가져오기
function loadPcList() {
    $.ajax({
        url: "/api/v1/pcs",
        type: "GET",
        success: function (pcList) {
            renderPcList(pcList);
        },
        error: function (xhr) {
            if (xhr.status === 401 || xhr.status === 403) {
                alert("로그인이 필요합니다. 로그인해 주세요.");
                // 확인(또는 Enter)을 누르면 로그인 창으로 이동
                location.href = "/html/ss/login.html";
                return;
            }
            alert("PC 목록을 불러오지 못했습니다. (" + xhr.status + ")");
        }
    });
}

// 받아온 목록으로 표 채우기
function renderPcList(pcList) {
    const $tbody = $("#pcList");
    $tbody.empty();   // 기존 줄 비우기

    if (pcList.length === 0) {
        $tbody.append('<tr><td colspan="5">등록된 PC가 없습니다.</td></tr>');
        return;
    }

    pcList.forEach(function (pc) {
        const $row = $("<tr>");

        $row.append($("<td>").text(pc.name));
        $row.append($("<td>").text(pc.specs));
        $row.append($("<td>").text(pc.price.toLocaleString("ko-KR") + "원"));
        $row.append($("<td>").text(pc.status === "SALE" ? "판매중" : "판매완료"));

        // 관리 칸: 수정 버튼 (PC 정보를 버튼에 담아둔다)
        const $editBtn = $('<button type="button" class="pc-edit-btn">수정</button>')
            .data("pc", pc);
        $row.append($("<td>").append($editBtn));

        if (pc.status === "SOLD_OUT") {
            $row.addClass("sold-out");
        }

        $tbody.append($row);
    });
}