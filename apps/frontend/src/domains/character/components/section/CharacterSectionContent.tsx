import type { EquipmentSelection } from '../../hooks/useEquipmentSelection';
import type { CharacterResponse, CharacterSectionId } from '../../model/types';
import { EquipmentWindow } from '../equipment/EquipmentWindow';
import { HexaCoreList } from '../hexa/HexaCoreList';
import { SetEffectList } from '../set-effect/SetEffectList';
import { AbilityList } from '../stat/AbilityList';
import { HyperStatList } from '../stat/HyperStatList';
import { StatList } from '../stat/StatList';
import { SymbolList } from '../symbol/SymbolList';

type CharacterSectionContentProps = {
  id: CharacterSectionId;
  data: CharacterResponse;
  selection: EquipmentSelection;
};

/** 섹션 ID에 맞는 내용을 그립니다. 레이아웃은 배치만 정하고 내용은 이 컴포넌트를 공유합니다. */
export const CharacterSectionContent = ({ id, data, selection }: CharacterSectionContentProps) => {
  switch (id) {
    case 'equipment':
      return <EquipmentWindow characterImage={data.basic.info.imageUrl} selection={selection} />;
    case 'stat':
      return <StatList stat={data.stat} />;
    case 'hyper-stat':
      return <HyperStatList hyperStat={data['hyper-stat']} />;
    case 'ability':
      return <AbilityList ability={data.ability} />;
    case 'symbol':
      return <SymbolList symbol={data['symbol-equipment']} />;
    case 'set-effect':
      return <SetEffectList setEffect={data['set-effect']} />;
    case 'hexa':
      return <HexaCoreList hexamatrix={data.hexamatrix} />;
  }
};
