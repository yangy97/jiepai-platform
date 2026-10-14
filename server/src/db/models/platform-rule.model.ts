/**
 * platform_rules 表模型（平台规则，docs/changes/013）
 * 管理端发布落 pending → 管理员审核 approved 才在小程序展示；is_default 全表唯一兜底。
 */
import { DataTypes, Model, type Sequelize, type Optional } from 'sequelize';

export interface PlatformRuleAttributes {
  id: number;
  /** general 总则 / publish 发单 / accept 接单 / reward 赏罚 */
  category: string;
  title: string;
  content: string;
  /** 默认规则（唯一） */
  is_default: number;
  /** pending 待审 / approved 已生效 / rejected 已驳回 */
  status: string;
  reject_reason: string;
  /** 发布人 users.id */
  created_by: number;
  audit_at: string | null;
  created_at: string;
  updated_at: string;
}

export type PlatformRuleCreationAttributes = Optional<
  PlatformRuleAttributes,
  'id' | 'is_default' | 'status' | 'reject_reason' | 'created_by' | 'audit_at' | 'created_at' | 'updated_at'
>;

export class PlatformRule
  extends Model<PlatformRuleAttributes, PlatformRuleCreationAttributes>
  implements PlatformRuleAttributes
{
  declare id: number;
  declare category: string;
  declare title: string;
  declare content: string;
  declare is_default: number;
  declare status: string;
  declare reject_reason: string;
  declare created_by: number;
  declare audit_at: string | null;
  declare created_at: string;
  declare updated_at: string;
}

/** 由 src/db/models/index.ts 调用 */
export function initPlatformRuleModel(sequelize: Sequelize): void {
  PlatformRule.init(
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      category: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'general' },
      title: { type: DataTypes.STRING(100), allowNull: false },
      content: { type: DataTypes.TEXT, allowNull: false },
      is_default: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'pending' },
      reject_reason: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
      created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      audit_at: { type: DataTypes.DATE, allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false },
      updated_at: { type: DataTypes.DATE, allowNull: false },
    },
    {
      sequelize,
      tableName: 'platform_rules',
      freezeTableName: true,
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [{ fields: ['status', 'category'] }],
    },
  );
}
