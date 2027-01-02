<!-- ai-review-meta: source-sha256:19c6bc4ca9e304ca -->
你好！我是你的算法面试官。针对你提交的这道 LeetCode 1045. "Customers Who Bought All Products" 的 MySQL 查询代码，我的评估报告如下：

### 1. 时间复杂度
* **Big-O**：$O(N + M)$ （其中 $N$ 为 `Customer` 表的行数，$M$ 为 `Product` 表的行数）
* **一句话推导**：全表扫描 `Product` 计算总商品数耗时 $O(M)$，随后对 `Customer` 表进行分组聚合（`GROUP BY` + `COUNT(DISTINCT)`）耗时 $O(N)$，两阶段串行执行取较大者。

### 2. 空间复杂度
* **Big-O**：$O(U + M)$ （其中 $U$ 为 `Customer` 表中不重复的 `customer_id` 数量）
* **辅助空间**：数据库引擎在执行 `GROUP BY` 和 `COUNT(DISTINCT)` 时，需要在内存/临时表中维护每个用户的去重哈希集合，空间开销为 $O(U)$；子查询计算产品总数开销常数级。

### 3. 最优性判断
* **是否已达理论最优**：**否（存在优化空间）**。
* **更优解思路**：
  当前解法使用了 `COUNT(DISTINCT product_key)`，在大数据量下，`DISTINCT` 需要昂贵的排序或哈希去重操作，且容易触发磁盘临时表。
  **更优解（JOIN + 提前去重 或 `NOT EXISTS`）**：
  通过 `Customer` 先内连接或左连接 `Product`，或者使用 `NOT EXISTS` 检查某用户是否“缺少”任一商品。例如利用 `GROUP BY` 配合 `HAVING` 比较行数（前提是 `Customer` 表中同一用户对同一商品可能重复购买，需先去重）：
  ```sql
  SELECT customer_id
  FROM (SELECT DISTINCT customer_id, product_key FROM Customer) c
  GROUP BY customer_id
  HAVING COUNT(product_key) = (SELECT COUNT(*) FROM Product);
  ```
  或者使用关系除法（`NOT EXISTS`），在部分优化器下能更早剪枝。

### 4. 工程与常数项体检
* **执行计划隐患**：`COUNT(DISTINCT ...)` 在 MySQL 中常数项较高，如果 `Customer` 表极度庞大，容易导致内存临时表溢出（转为磁盘 MyISAM/InnoDB 临时表），严重拖慢查询。
* **语义边界**：代码隐含假设了 `Customer` 表中的 `product_key` 必然存在于 `Product` 表中。如果存在脏数据（用户买了 `Product` 表中没有的商品），`COUNT(DISTINCT)` 可能会误判，不过通常 LeetCode 题目保证外键一致性。

### 5. 30秒面试口述话术
> “这道题我使用了分组聚合的思路。核心逻辑是通过 `GROUP BY customer_id` 聚合每个客户购买的独立商品数，并用 `HAVING` 子句与 `Product` 表的总商品数进行比对。时间复杂度是 $O(N + M)$，主要开销在于 `Customer` 表的聚合与 `COUNT(DISTINCT)` 去重。虽然逻辑清晰、代码简洁，但在工业界大数据场景下，`COUNT(DISTINCT)` 的常数项较高，若追求极致性能，可以考虑先对 `Customer` 去重再做连接，或者使用 `NOT EXISTS` 的关系除法来避免高昂的去重开销。”
