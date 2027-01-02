<!-- ai-review-meta: source-sha256:75fdf1a94222c99c -->
你好！我是你的算法面试官。我们来对你提交的这道 SQL 题目（LeetCode 1045. 买下所有产品的客户）进行代码评审。

以下是结构化分析报告：

### 1. 时间复杂度
* **Big-O**：$O(N + M)$，其中 $N$ 为 `Customer` 表的总行数，$M$ 为 `Product` 表的总行数。
* **一句话推导**：全表扫描 `Product` 计算总产品数耗时 $O(M)$，扫描 `Customer` 进行分组聚合耗时 $O(N)$，整体受限于数据库的表扫描与聚合开销。

### 2. 空间复杂度
* **Big-O**：$O(U + P)$ （额外辅助空间），其中 $U$ 为去重后的客户数，$P$ 为去重后的产品数。
* **空间区分**：`ProductCount` 产生常量级存储（1行1列），但 `GROUP BY c.customer_id` 并在内存/磁盘中计算 `COUNT(DISTINCT c.product_key)` 需要维护每个客户购买的产品哈希表或排序状态，属于必要的**中间聚合状态空间**。

### 3. 最优性判断
* **是否已达理论最优**：**未达极致最优**。
* **更优解思路**：
  当前解法使用了 `CROSS JOIN` 加上 `HAVING COUNT(DISTINCT ...)`，涉及两次显式/隐式的去重操作（`COUNT(DISTINCT)`），在数据量大时开销较高。
  更优雅且常数项更优的写法是利用 **`GROUP BY` + `HAVING` 比较组内不重复产品数与产品表总数**，或者使用 **`NOT EXISTS` / `NOT IN`（双重否定）**，最推荐的是用 `GROUP BY` 配合 `HAVING COUNT(DISTINCT product_key) = (SELECT COUNT(*) FROM Product)`，避免不必要的 `CROSS JOIN`。甚至更高效的写法是：
  ```sql
  SELECT customer_id
  FROM Customer
  GROUP BY customer_id
  HAVING COUNT(DISTINCT product_key) = (SELECT COUNT(*) FROM Product);
  ```

### 4. 工程与常数项体检
* **连接与笛卡尔积风险**：使用了 `CROSS JOIN ProductCount`。虽然 `ProductCount` 只有一行，逻辑上等同于广播一个标量，但部分老旧优化器可能会产生不必要的嵌套循环开销。
* **去重性能瓶颈**：`COUNT(DISTINCT ...)` 在 SQL 执行中通常需要耗费排序或哈希去重的代价，如果 `Customer` 表极大，这一步是性能热点。
* **边界处理**：当 `Product` 表为空或 `Customer` 表为空时，该查询能正确返回空集，具备良好的鲁棒性。

### 5. 30秒面试口述话术
> “面试官您好，这道题我的核心思路是‘**求全**’。
> 首先，我通过一个 CTE（`ProductCount`）获取了商城总共需要售卖的产品种类数。
> 接着，主查询对 `Customer` 表按 `customer_id` 进行分组，利用 `HAVING` 子句统计每个用户实际购买的不同产品数量（`COUNT(DISTINCT)`）。
> 最后，通过 `CROSS JOIN` 将用户的实际购买数与总产品数进行对齐过滤，筛选出两者相等的 `customer_id`。
> 该方案的时间复杂度是 $O(N + M)$，主要开销在于两张表的扫描与分组聚合。”
