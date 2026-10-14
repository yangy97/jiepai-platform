/**
 * posts 表模型（圈子/社交媒体内容，docs/changes/010）
 * 发布后 status=pending 待管理端审核，仅 approved 在圈子展示。
 */
import { DataTypes, Model, type Sequelize, type Optional } from 'sequelize';

export interface PostAttributes {
  id: number;
  /** 作者 users.id */
  user_id: number;
  /** 文案 ≤500 字 */
  content: string;
  /** image 图片（≤6 张）/ video 视频（1 个），二者互斥 */
  media_type: string;
  /** JSON 数组字符串（media_type=image 时使用） */
  images: string;
  /** 视频 URL（media_type=video 时使用） */
  video: string;
  /** 作业地点 */
  location: string;
  /** 标签，逗号分隔 */
  tags: string;
  /** pending 待审 / approved 已通过 / rejected 已驳回 */
  status: string;
  /** 驳回原因（status=rejected 时有值） */
  reject_reason: string;
  /** 审核时间 */
  audit_at: string | null;
  /** 点赞数（post_likes 唯一键防重 + 原子增减） */
  likes_count: number;
  created_at: string;
  updated_at: string;
}

export type PostCreationAttributes = Optional<
  PostAttributes,
  'id' | 'reject_reason' | 'audit_at' | 'likes_count' | 'created_at' | 'updated_at'
>;

export class Post
  extends Model<PostAttributes, PostCreationAttributes>
  implements PostAttributes
{
  declare id: number;
  declare user_id: number;
  declare content: string;
  declare media_type: string;
  declare images: string;
  declare video: string;
  declare location: string;
  declare tags: string;
  declare status: string;
  declare reject_reason: string;
  declare audit_at: string | null;
  declare likes_count: number;
  declare created_at: string;
  declare updated_at: string;
}

/** 由 src/db/models/index.ts 调用 */
export function initPostModel(sequelize: Sequelize): void {
  Post.init(
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      content: { type: DataTypes.STRING(500), allowNull: false, defaultValue: '' },
      media_type: { type: DataTypes.STRING(8), allowNull: false, defaultValue: 'image' },
      images: { type: DataTypes.TEXT, allowNull: true },
      video: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
      location: { type: DataTypes.STRING(100), allowNull: false, defaultValue: '' },
      tags: { type: DataTypes.STRING(200), allowNull: false, defaultValue: '' },
      status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'pending' },
      reject_reason: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
      audit_at: { type: DataTypes.DATE, allowNull: true },
      likes_count: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      created_at: { type: DataTypes.DATE, allowNull: false },
      updated_at: { type: DataTypes.DATE, allowNull: false },
    },
    {
      sequelize,
      tableName: 'posts',
      freezeTableName: true,
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        { fields: ['status', 'created_at'] },
        { fields: ['user_id', 'status'] },
      ],
    },
  );
}
