# Write your MySQL query statement below
SELECT 
    Students.student_id,
    Students.student_name,
    Subjects.subject_name,
    COUNT(e.subject_name) AS attended_exams
FROM
    Students 
CROSS JOIN Subjects 
LEFT JOIN  Examinations e
    ON (e.subject_name = Subjects.subject_name
        AND e.student_id = Students.student_id)
GROUP BY Students.student_id, Subjects.subject_name
ORDER BY Students.student_id, Subjects.subject_name;