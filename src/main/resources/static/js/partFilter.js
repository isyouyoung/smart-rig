// 부품 찾기 세부 구분 버튼 (공용)
// 매입부품 등록(stockin.html)과 매입가 계산(buy.html)이 같이 쓴다.
//
// 종류에서 램이나 SSD를 고르면 규격(DDR4, NVMe...)과 회사(삼성전자 ~ 기타) 버튼이 나와서 목록을 줄여 준다.
// 버튼은 실제 등록된 부품에 있는 값으로만 만들어서, DB에 새 회사를 넣으면 버튼도 저절로 생긴다.
//
// 다른 부품에도 쓰고 싶으면 PART_FILTERS에 한 줄 추가하면 된다.
//   field: 부품의 어느 값으로 나눌지 / label: 줄 앞에 붙는 이름 / first, last: 맨 앞, 맨 뒤에 둘 값

const PART_FILTERS = {
    RAM: [
        { field: "generation", label: "규격", first: ["DDR3", "DDR4", "DDR5"], last: ["고철"] },
        { field: "manufacturer", label: "회사", first: ["삼성전자", "SK하이닉스"], last: ["외산", "기타", "고철"] }
    ],
    SSD: [
        { field: "generation", label: "규격", first: ["SATA", "M.2 SATA", "NVMe"], last: ["저용량"] },
        { field: "manufacturer", label: "회사", first: ["삼성전자", "SK하이닉스"], last: ["외산", "기타"] }
    ]
};

// $box: 버튼을 그릴 곳 / getModels: 지금 부품 목록을 돌려주는 함수 / onChange: 버튼을 누르면 불린다
function createPartFilter($box, getModels, onChange) {

    let type = "";
    let selected = {};   // field -> 고른 값 (없으면 "전체")

    // 앞에 둘 값 → 나머지(가나다순) → 뒤에 둘 값
    function sortValues(values, row) {
        function rank(v) {
            if (row.first.indexOf(v) !== -1) return row.first.indexOf(v);
            if (row.last.indexOf(v) !== -1) return 1000 + row.last.indexOf(v);
            return 500;
        }
        return values.sort(function (a, b) {
            return (rank(a) - rank(b)) || a.localeCompare(b, "ko");
        });
    }

    // 버튼 줄 그리기. 아래 줄은 위 줄에서 고른 것에 실제로 있는 값만 보여준다 (DDR3면 DDR3에 있는 회사만)
    function draw() {
        $box.empty();
        let pool = getModels().filter(function (m) { return m.itemType === type; });

        (PART_FILTERS[type] || []).forEach(function (row) {
            const values = [];
            pool.forEach(function (m) {
                const v = m[row.field];
                if (v && values.indexOf(v) === -1) values.push(v);
            });
            // 위 줄을 바꿔서 없어진 값은 "전체"로 되돌린다
            if (values.indexOf(selected[row.field]) === -1) delete selected[row.field];

            const $line = $('<div class="part-filter-row">')
                .append($('<span class="part-filter-label">').text(row.label));
            [""].concat(sortValues(values, row)).forEach(function (v) {
                $line.append($('<button type="button" class="part-chip">')
                    .text(v || "전체")
                    .toggleClass("active", (selected[row.field] || "") === v)
                    .data({ field: row.field, value: v }));
            });
            $box.append($line);

            if (selected[row.field]) {
                pool = pool.filter(function (m) { return m[row.field] === selected[row.field]; });
            }
        });
    }

    $box.on("click", ".part-chip", function () {
        const field = $(this).data("field");
        const value = $(this).data("value");
        if (value) selected[field] = value; else delete selected[field];
        draw();
        onChange();
    });

    return {
        // 종류를 바꿨을 때: 고른 것 초기화
        setType: function (newType) {
            type = newType;
            selected = {};
            draw();
        },
        // 부품 목록이 새로 왔을 때: 고른 건 그대로 두고 버튼만 다시
        refresh: draw,
        // 이 부품이 고른 조건에 맞는지
        match: function (m) {
            return Object.keys(selected).every(function (f) { return m[f] === selected[f]; });
        }
    };
}
