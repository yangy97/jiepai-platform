/**
 * worker_credentials 表模型（服务主页-服务资质，docs/changes/015；无 updated_at）
 */
import { DataTypes, Model, type Sequelize, type Optional } from 'sequelize';

export interface WorkerCredentialAttributes {
  id: number;
  user_id: number;
  /** 资质类型 CAAC/UTC/运营合格证/营业执照/其他 */
  ctype: string;
  /** 资质名称/编号 */
  title: string;
  /** 证书照片 URL */
  image: string;
  created_at: string;
}

export type WorkerCredentialCreationAttributes = Optional<
  WorkerCredentialAttributes,
  'id' | 'ctype' | 'title' | 'image' | 'created_at'
>;

export class WorkerCredential
  extends Model<WorkerCredentialAttributes, WorkerCredentialCreationAttributes>
  implements WorkerCredentialAttributes
{
  declare id: number;
  declare user_id: number;
  declare ctype: string;
  declare title: string;
  declare image: string;
  declare created_at: string;
}

/** 由 src/db/models/index.ts 调用 */
export function initWorkerCredentialModel(sequelize: Sequelize): void {
  WorkerCredential.init(
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      ctype: { type: DataTypes.STRING(30), allowNull: false, defaultValue: '' },
      title: { type: DataTypes.STRING(100), allowNull: false, defaultValue: '' },
      image: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
      created_at: { type: DataTypes.DATE, allowNull: false },
    },
    {
      sequelize,
      tableName: 'worker_credentials',
      freezeTableName: true,
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
      indexes: [{ fields: ['user_id'] }],
    },
  );
}
