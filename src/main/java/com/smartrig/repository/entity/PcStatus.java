package com.smartrig.repository.entity;

public enum PcStatus {
    SALE,      // 판매중
    RESERVED,  // 예약중 (손님이 찜해 둔 상태, 부품은 아직 PC 안에 있음)
    SOLD_OUT   // 판매완료
}
