/*
选邻接表还是邻接矩阵，核心看三个指标：图的稠密程度（$E$ 和 $V^2$ 的关系）、高频操作是什么（找邻居 vs 查两点有没有边/改边权），以及节点规模 $V$。
1. 什么时候用邻接表（大多数刷题与工程场景的首选）
邻接表（如 vector<vector<int>> 或 vector<vector<pair<int, int>>>）只存真实存在的边，空间复杂度 $O(V + E)$，遍历某点邻居的时间与该点度数成正比。
适合用邻接表的情况：
稀疏图（$E \ll V^2$）：比如课程依赖、任务调度、社交关系网、网格图/树延伸出的图，边数远小于 $V^2$。邻接矩阵会浪费大量空间和时间扫空白格子。
高频遍历邻居：BFS、DFS、拓扑排序、Dijkstra（配合小根堆）等算法，核心动作都是“拿到当前点 u，把它的所有邻居扫一遍”，邻接表最快。
节点数较多（比如 $V \ge 2000$ 或上万）：$V \times V$ 的二维数组很容易爆内存（比如 $V = 20000$ 时，一个 int 矩阵就要 $4 \times 10^8 \times 4\text{ bytes} \approx 1.6\text{ GB}$）。
可能存在重边：邻接表天然允许同一对 (u, v) 出现多次，不需要额外处理覆盖问题。
2. 什么时候用邻接矩阵（特定结构或高频随机查边）
邻接矩阵（如 vector<vector<int>>）用 $V \times V$ 的二维数组表示任意两点 (i, j) 的关系，空间复杂度 $O(V^2)$。
适合用邻接矩阵的情况：
频繁 $O(1)$ 查询或修改某条具体边 (u, v)：比如直接问 graph[u][v] 连通吗、边权是多少、顺手改个权重，矩阵是一步到位；邻接表查单条边要遍历 adj[u] 的整段列表。
稠密图（$E$ 接近 $V^2$）：边很多的时候，邻接表的指针/容器开销不再有明显优势，矩阵紧凑且连续内存访问友好。
节点数很小（通常 $V \le 500 \sim 1000$）且算法本身按矩阵运转：最典型的就是 Floyd-Warshall 全源最短路（本身就是三重循环枚举 k, i, j，时间 $O(V^3)$，用 dist[i][j] 矩阵最自然），或者部分稠密图上的朴素 Prim / 稠密版 Dijkstra。
*/
class Solution {
public:
    vector<int> findOrder(int numCourses, vector<vector<int>>& prerequisites) {
        // adj[prereq] 存放修完 prereq 后可以解锁的后续课程
        vector<vector<int>> adj(numCourses);
        vector<int> inDegree(numCourses, 0);

        for (const auto& rule : prerequisites) {
            int course = rule[0];
            int prereq = rule[1];
            adj[prereq].push_back(course);
            ++inDegree[course];
        }

        queue<int> q;
        for (int i = 0; i < numCourses; ++i) {
            if (inDegree[i] == 0) {
                q.push(i);
            }
        }

        vector<int> ans;
        ans.reserve(numCourses);

        while (!q.empty()) {
            int u = q.front();
            q.pop();
            ans.push_back(u);

            for (int v : adj[u]) {
                if (--inDegree[v] == 0) {
                    q.push(v);
                }
            }
        }

        return static_cast<int>(ans.size()) == numCourses ? ans : vector<int>{};
    }
};
