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
