/**
 * worker_devices 表模型（服务主页-作业设备，docs/changes/015；无 updated_at）
 */
import { DataTypes, Model, type Sequelize, type Optional } from 'sequelize';

export interface WorkerDeviceAttributes {
  id: number;
  user_id: number;
  /** 品牌（大疆、极飞、中测等） */
  brand: string;
  /** 型号（T100S、FC100、KF-150等） */
  model: string;
  /** 最大载重（公斤） */
  max_load: string;
  /** 最大飞行距离（公里） */
  max_range: string;
  /** 备注（数量/挂载/时长/保险/场景） */
  remark: string;
  created_at: string;
}

export type WorkerDeviceCreationAttributes = Optional<
  WorkerDeviceAttributes,
  'id' | 'brand' | 'model' | 'max_load' | 'max_range' | 'remark' | 'created_at'
>;

export class WorkerDevice
  extends Model<WorkerDeviceAttributes, WorkerDeviceCreationAttributes>
  implements WorkerDeviceAttributes
{
  declare id: number;
  declare user_id: number;
  declare brand: string;
  declare model: string;
  declare max_load: string;
  declare max_range: string;
  declare remark: string;
  declare created_at: string;
}

/** 由 src/db/models/index.ts 调用 */
export function initWorkerDeviceModel(sequelize: Sequelize): void {
  WorkerDevice.init(
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      brand: { type: DataTypes.STRING(50), allowNull: false, defaultValue: '' },
      model: { type: DataTypes.STRING(50), allowNull: false, defaultValue: '' },
      max_load: { type: DataTypes.STRING(20), allowNull: false, defaultValue: '' },
      max_range: { type: DataTypes.STRING(20), allowNull: false, defaultValue: '' },
      remark: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
      created_at: { type: DataTypes.DATE, allowNull: false },
    },
    {
      sequelize,
      tableName: 'worker_devices',
      freezeTableName: true,
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
      indexes: [{ fields: ['user_id'] }],
    },
  );
}
