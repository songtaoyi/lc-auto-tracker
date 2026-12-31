# Write your MySQL query statement below
-- SELECT 
--     stu.student_id,
--     stu.student_name,
--     sub.subject_name,
--     COUNT(e.subject_name) AS attended_exams
-- FROM Students stu
-- CROSS JOIN Subjects sub
-- LEFT JOIN  Examinations e
--     ON e.subject_name = sub.subject_name
--         AND e.student_id = stu.student_id
-- GROUP BY 
--     stu.student_id,
--     stu.student_name,
--     sub.subject_name
-- ORDER BY 
--     stu.student_id,
--     sub.subject_name;

#性能更高的写法
#先聚合再关联（Pre-aggregate before Join）。
-- 降低内存和临时表开销：直接 CROSS JOIN + LEFT JOIN 大表时，数据库需要在中间结果集里暂存所有明细行再去 GROUP BY；先在子查询里按 (student_id, subject_name) 压扁成汇总值，真正参与 LEFT JOIN 的数据量会骤降几个数量级。
-- 避免 1-to-N 关联导致统计翻倍（Fan-out 问题）：以后如果你需要同时关联两张以上的一对多明细表（比如同时统计每个学生的考试次数和作业提交次数），直接连会相互笛卡尔放大导致 COUNT/SUM 全部算重；各自先在子查询里 GROUP BY 聚合完再 LEFT JOIN，逻辑上也更干净、不容易出错。
SELECT
    s.student_id,
    s.student_name,
    sub.subject_name,
    COALESCE(e.attended_exams, 0) AS attended_exams
FROM Students s
CROSS JOIN Subjects sub
LEFT JOIN (
    SELECT student_id, subject_name, COUNT(*) AS attended_exams
    FROM Examinations
    GROUP BY student_id, subject_name
) e
    ON e.student_id = s.student_id
    AND e.subject_name = sub.subject_name
ORDER BY
    s.student_id,
    sub.subject_name;
