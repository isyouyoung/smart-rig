package com.smartrig.service.impl;

import com.smartrig.dto.CpuStockResponseDTO;
import com.smartrig.dto.ModelCreateRequestDTO;
import com.smartrig.dto.ModelUpdateRequestDTO;
import com.smartrig.exception.ModelNotFoundException;
import com.smartrig.mapper.CpuStockMapper;
import com.smartrig.repository.StockRepository;
import com.smartrig.repository.entity.ModelEntity;
import com.smartrig.repository.entity.StockEntity;
import com.smartrig.service.IModelService;
import org.springframework.stereotype.Service;
import com.smartrig.repository.ModelRepository;
import com.smartrig.dto.ModelResponseDTO;
import com.smartrig.mapper.ModelMapper;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

// IModelService를 구현하는 Service 클래스이다.
// 실제 비즈니스 로직을 작성하는 계층이다.
@Service
public class ModelService implements IModelService {

    // DB 접근을 위해 ModelRepository를 주입받는다.
    private final ModelRepository modelRepository;

    private final StockRepository stockRepository;

    // 생성자를 통해 ModelRepository를 주입받는다.
    public ModelService(ModelRepository modelRepository,
                        StockRepository stockRepository
    ) {
        this.modelRepository = modelRepository;
        this.stockRepository = stockRepository;
    }

    // Model 생성 기능을 구현하는 메서드이다.
    // Controller에서 전달받은 CreateDTO를 Entity로 변환 후 저장한다.
    // 저장된 Entity는 ResponseDTO로 변환하여 반환한다.
    @Transactional
    @Override
    public ModelResponseDTO saveModel(ModelCreateRequestDTO dto) {
        // 1. DTO -> Entity 변환
        ModelEntity entity = ModelMapper.toEntity(dto);

        // 2. DB 저장 (저장된 객체에는 PK, 생성일자 등이 포함되어 돌아옴)
        ModelEntity savedEntity = modelRepository.save(entity);

        // 3. Entity -> DTO 변환 후 반환
        return ModelMapper.toDTO(savedEntity);
    }

    // Model 목록 조회 기능을 구현하는 메서드이다.
    // 현재는 구현 전 단계이므로 null을 반환한다.
    @Override
    public List<ModelResponseDTO> getModelList() {

        return modelRepository.findAll()
                .stream()
                .map(ModelMapper::toDTO)
                .toList();
    }

    @Override
    public List<ModelResponseDTO> getModelListByItemType(String itemType) {

        return modelRepository.findByItemType(itemType)
                .stream()
                .map(ModelMapper::toDTO)
                .toList();
    }

    @Override
    public List<CpuStockResponseDTO> getCpuListWithStock() {

        List<ModelEntity> cpuList =
                modelRepository.findByItemType("CPU");

        return cpuList.stream()
                .map(model -> {

                    StockEntity stock =
                            stockRepository.findByModelId(model.getModelId())
                                    .orElse(null);

                    return CpuStockMapper.toDTO(model, stock);

                })
                .toList();
    }

    @Override
    public List<CpuStockResponseDTO> getCpuListWithStockByGeneration(
            String generation
    ) {

        List<ModelEntity> cpuList =
                modelRepository.findByItemTypeAndGeneration(
                        "CPU",
                        generation
                );

        return cpuList.stream()
                .map(model -> {

                    StockEntity stock =
                            stockRepository.findByModelId(model.getModelId())
                                    .orElse(null);

                    return CpuStockMapper.toDTO(model, stock);

                })
                .toList();
    }

    @Override
    public List<CpuStockResponseDTO> getBoardListWithStockBySocket(String socket) {

        List<ModelEntity> boardList =
                modelRepository.findByItemTypeAndSocket("BOARD", socket);

        return boardList.stream()
                .map(model -> {

                    StockEntity stock =
                            stockRepository.findByModelId(model.getModelId())
                                    .orElse(null);

                    return CpuStockMapper.toDTO(model, stock);

                })
                .toList();
    }

    // 램: 세대(DDR2/DDR3/DDR4)별 목록 + 재고
    // MODEL.generation에 DDR 종류를 넣어뒀으니 CPU 세대 조회와 같은 Repository 메서드를 쓴다.
    // 응답 DTO도 CPU/메인보드와 같은 것을 재사용한다 (원칙 2: 필드가 달라져야 할 때 분리)
    @Override
    public List<CpuStockResponseDTO> getRamListWithStockByGeneration(String generation) {

        List<ModelEntity> ramList =
                modelRepository.findByItemTypeAndGeneration("RAM", generation);

        return ramList.stream()
                .map(model -> {

                    StockEntity stock =
                            stockRepository.findByModelId(model.getModelId())
                                    .orElse(null);

                    return CpuStockMapper.toDTO(model, stock);

                })
                .toList();
    }

    // 공용: 부품 종류 + 구분별 목록 + 재고
    // 램 전용 메서드와 하는 일은 같고, "RAM" 자리를 파라미터로 받는다.
    // 부품마다 같은 메서드를 복사하지 않으려고 만듦 (원칙 2: 두 번째 부품에서 불편해져서 일반화)
    @Override
    public List<CpuStockResponseDTO> getPartListWithStock(String itemType, String generation) {

        List<ModelEntity> partList =
                modelRepository.findByItemTypeAndGeneration(itemType, generation);

        return partList.stream()
                .map(model -> {

                    StockEntity stock =
                            stockRepository.findByModelId(model.getModelId())
                                    .orElse(null);

                    return CpuStockMapper.toDTO(model, stock);

                })
                .toList();
    }

    // modelName으로 특정 Model을 조회하는 기능을 구현하는 메서드이다.
    // 실제 DB 조회는 Repository의 findByModelName()을 통해 수행한다.
    @Override
    public ModelResponseDTO getModelByName(String modelName) {

        ModelEntity entity = modelRepository.findByModelName(modelName)
                .orElseThrow(() -> new ModelNotFoundException("해당 모델이 없습니다."));

        return ModelMapper.toDTO(entity);
    }

    @Override
    public ModelResponseDTO getModelById(Long modelId) {

        ModelEntity entity = modelRepository.findById(modelId)
                .orElseThrow(() -> new ModelNotFoundException("해당 모델이 없습니다."));

        return ModelMapper.toDTO(entity);
    }

    // modelId(PK)로 삭제할 Model을 먼저 조회한다.
    // 존재하지 않으면 ModelNotFoundException을 발생시킨다.
    // 조회된 Entity를 Repository의 delete()로 삭제한다.
    @Transactional
    @Override
    public void deleteModelById(Long modelId) {

        ModelEntity entity = modelRepository.findById(modelId)
                .orElseThrow(() ->
                        new ModelNotFoundException("삭제할 모델이 존재하지 않습니다. ID: " + modelId)
                );

        modelRepository.delete(entity);
    }

    @Transactional
    @Override
    public ModelResponseDTO updateModel(ModelUpdateRequestDTO requestDTO) {

        ModelEntity entity = modelRepository.findById(requestDTO.modelId())
                .orElseThrow(() ->
                        new ModelNotFoundException("수정할 모델이 존재하지 않습니다. ID: " + requestDTO.modelId()
                        )
                );

        entity.update(
                requestDTO.itemType(),
                requestDTO.manufacturer(),
                requestDTO.series(),
                requestDTO.generation(),
                requestDTO.socket(),
                requestDTO.modelName(),
                requestDTO.modelNumber(),
                requestDTO.status()
        );

        return ModelMapper.toDTO(entity);
    }

}