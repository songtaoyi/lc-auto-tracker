<!-- ai-review-meta: source-sha256:b86a9b9c4cca8936 -->
你好！我是资深算法面试官。针对你提交的 SQL 版本 LeetCode 626. 换座位（Exchange Seats）的题解，以下是我的专业评审与精炼分析：

### 1. 时间复杂度
* **Big-O**: $\mathcal{O}(N \log N)$
* **推导**: 虽无显式 JOIN，但 `OVER (ORDER BY id)` 和外层的 `ORDER BY id ASC` 触发了全表扫描与基于 `id` 的排序操作（Sorting），其中 $N$ 为表中的行数。

### 2. 空间复杂度
* **Big-O**: $\mathcal{O}(N)$ 额外辅助空间（输出空间计入结果集 $N$）
* **推导**: 窗口函数（Window Functions）在计算 `LEAD` 和 `LAG` 以及最后的 `ORDER BY` 时，数据库引擎需要在内存（或溢出到磁盘的临时文件）中维护和存储中间结果集。

### 3. 最优性判断
* **是否已达理论最优**: **否**。
* **更优解思路**: 
  从理论上讲，该问题可以通过纯数学和条件表达式在 $\mathcal{O}(N)$ 时间和 $\mathcal{O}(N)$ 空间内解决，**无需显式排序**。
  更优的写法（如利用位运算或算术推导结合 `CASE WHEN` 与 `JOIN`，或使用 `MOD` + `GROUP BY` 思想）可以避免 `ORDER BY` 带来的额外排序开销：
  ```sql
  SELECT 
      CASE
          WHEN MOD(id, 2) = 1 AND id < (SELECT MAX(id) FROM Seat) THEN id + 1
          WHEN MOD(id, 2) = 1 AND id = (SELECT MAX(id) FROM Seat) THEN id
          ELSE id - 1
      END AS id,
      student
  FROM Seat
  ORDER BY id; -- 这里的 ORDER BY 仅用于题目要求的输出顺序，若业务允许甚至可省
  ```
  或者经典的免排序解法：
  ```sql
  SELECT 
      (CASE 
          WHEN MOD(id, 2) = 1 AND id + 1 <= (SELECT MAX(id) FROM Seat) THEN id + 1
          WHEN MOD(id, 2) = 1 THEN id
          ELSE id - 1 
      END) AS id,
      student
  FROM Seat
  ORDER BY id;
  ```

### 4. 工程与常数项体检
* **窗口函数开销**: `LEAD` 和 `LAG` 虽然代码优雅、可读性高，但在部分老旧版本的 MySQL 中，窗口函数的常数项开销（Constant Factor）较大，不如直接通过 `id` 加减配合 `JOIN` 或子查询高效。
* **边界处理**: 巧妙利用了 `LEAD(student, 1, student)` 的第三个参数（Default值），完美处理了奇数行作为最后一行时的边界问题，避免了 `NULL` 的产生，值得肯定。
* **数据倾斜与索引**: 依赖 `ORDER BY id`，如果 `id` 不是主键或没有索引，全表排序代价高昂；但题目中 `id` 通常是聚簇索引，因此按 `id` 排序的常数项在实际运行中表现尚可。

---

### 5. 30秒面试口述话术

> “考官您好，这道题我采用了窗口函数 `LEAD` 和 `LAG` 来解决。
> 核心思路是利用 `CASE WHEN` 判断 `id` 的奇偶性：如果是奇数行，则通过 `LEAD` 获取下一行的学生，若不存在则默认取自身；如果是偶数行，则通过 `LAG` 获取上一行的学生。
> 时间复杂度为 $\mathcal{O}(N \log N)$，主要消耗在窗口函数和最终结果集的 `ORDER BY id` 排序上；空间复杂度为 $\mathcal{O}(N)$ 用于维护中间窗口状态。
> 这种写法的优势在于代码极其简洁且可读性高，完美处理了奇数总行数下最后一行的边界问题。”
