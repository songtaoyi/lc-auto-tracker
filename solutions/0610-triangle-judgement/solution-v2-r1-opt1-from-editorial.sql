# Write your MySQL query statement below

-- 为什么可以省略 > 0？

-- 把任意两个不等式相加就行：

-- $(x + y > z)$ 加上 $(x + z > y)$
-- 两边消去 $y$ 和 $z$，得到 $2x > 0 \implies x > 0$
-- 同理可证 $y > 0$、$z > 0$。

SELECT
    x,
    y,
    z,
    CASE
        WHEN x + y > z AND x + z > y AND z + y > x THEN 'Yes'
        ELSE 'No'
    END AS triangle
FROM
    Triangle