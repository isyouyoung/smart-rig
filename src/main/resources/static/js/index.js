$(document).ready(function () {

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

        location.href = "/html/index.html";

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

    // PC 제작 화면 이동
    $("#btnBuildPc").on("click", function () {

        location.href = "/html/build.html";

    });

    // 메인보드 화면 이동
    $("#btnMainBoard").on("click", function () {
        location.href = "/html/board.html";
    });

});