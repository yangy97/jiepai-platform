/**
 * post_likes 表模型（圈子点赞，uk_post_user 唯一键防重复点赞）
 */
import { DataTypes, Model, type Sequelize, type Optional } from 'sequelize';

export interface PostLikeAttributes {
  id: number;
  post_id: number;
  user_id: number;
  created_at: string;
}

export type PostLikeCreationAttributes = Optional<PostLikeAttributes, 'id' | 'created_at'>;

export class PostLike
  extends Model<PostLikeAttributes, PostLikeCreationAttributes>
  implements PostLikeAttributes
{
  declare id: number;
  declare post_id: number;
  declare user_id: number;
  declare created_at: string;
}

/** 由 src/db/models/index.ts 调用 */
export function initPostLikeModel(sequelize: Sequelize): void {
  PostLike.init(
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      post_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      created_at: { type: DataTypes.DATE, allowNull: false },
    },
    {
      sequelize,
      tableName: 'post_likes',
      freezeTableName: true,
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
      indexes: [{ unique: true, fields: ['post_id', 'user_id'] }],
    },
  );
}
