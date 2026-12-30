/**
 * 一键清理圈子演示数据。
 * 仅删除 images 包含 demo-circle- 的帖子、关联点赞和演示头像引用；保留演示资源文件，便于重新灌种子。
 */
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../src/db/pool';

async function main() {
  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    const [posts] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM posts WHERE images LIKE '%demo-circle-%' OR video LIKE '%demo-circle-%'",
    );
    const ids = posts.map((row) => Number(row.id)).filter((id) => id > 0);

    await conn.beginTransaction();
    for (const id of ids) {
      await conn.query<ResultSetHeader>('DELETE FROM post_likes WHERE post_id = ?', [id]);
      await conn.query<ResultSetHeader>('DELETE FROM posts WHERE id = ?', [id]);
    }
    await conn.query<ResultSetHeader>(
      "UPDATE users SET avatar = '' WHERE avatar LIKE '/uploads/avatar/demo-worker-%'",
    );
    await conn.commit();

    console.log(`[clear-circle-demo] 已删除 ${ids.length} 条演示帖；演示图片与头像资源已保留，可重新执行 db:seed 恢复`);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error('[clear-circle-demo] 清理失败：', err);
  process.exit(1);
});
