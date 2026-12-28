// class Solution {
// public:
//     int swimInWater(vector<vector<int>>& grid) {
//         if (grid.size() == 1)
//             return grid[0][0];
//         vector<vector<bool>> alreadyInPq(grid.size(),
//                                          vector<bool>(grid.size(), false));
//         alreadyInPq[0][0] = true;
//         priority_queue<array<int, 3>, vector<array<int, 3>>, greater<>> pq;
//         int curr = grid[0][0];
//         if (dfs(0, 0, alreadyInPq, grid, pq, curr))
//             return curr;
//         while (!pq.empty()) {
//             auto [h, r, c] = pq.top();
//             pq.pop();
//             curr = max(curr, h);
//             if (r == grid.size() - 1 && c == grid.size() - 1 ||
//                 dfs(r, c, alreadyInPq, grid, pq, curr)) {
//                 return curr;
//             }
//         }
//         return curr;
//     }

// private:
//     static constexpr int dir[4][2] = {{0, 1}, {1, 0}, {-1, 0}, {0, -1}};
//     bool
//     dfs(int row, int col, vector<vector<bool>>& alreadyInPq,
//         const vector<vector<int>>& grid,
//         priority_queue<array<int, 3>, vector<array<int, 3>>, greater<>>& pq,
//         int& curr) {
//         for (auto& [dr,dc] : dir) {
//             int r = row + dr;
//             int c = col + dc;
//             if (r >= 0 && r < grid.size() && c >= 0 && c < grid.size() &&
//                 alreadyInPq[r][c] == false) {
//                 alreadyInPq[r][c] = true;
//                 if (grid[r][c] <= curr) {
//                     if (r == grid.size() - 1 && c == grid.size() - 1 ||
//                     dfs(r, c, alreadyInPq, grid, pq, curr)) {
//                         return true;
//                     }
//                 } else {
//                     pq.push({grid[r][c], r, c});
//                 }
//             }
//         }
//         return false;
//     }
// };

/*
1. Dijkstra 五步核心骨架（记忆口诀）
建表 + 起点归零：dist 数组全设为 INT_MAX，只有 dist[start] = 0（矩阵题里是 grid[0][0]）。
建小顶堆 + 起点入堆：priority_queue<..., greater<>> pq; pq.push({初始代价, 起点});
弹堆顶 + 懒删除：只要发现 d > dist[u]，说明堆里存的是过期的旧记录，直接 continue。
（单终点优化）早停：第一次弹出终点时，可以直接 return d。
松弛邻居（必须加花括号）：算出新代价 nd，只要 nd < dist[v]，就同时更新 dist[v] = nd 和 pq.push({nd, v})。
*/
// class Solution {
// public:
//     int swimInWater(vector<vector<int>>& grid) {
//         int n = grid.size();
//         static constexpr int dirs[4][2] = {{0, 1}, {1, 0}, {-1, 0}, {0, -1}};
//         vector<vector<int>>dist(n, vector<int>(n, INT_MAX));
//         dist[0][0] = grid[0][0];
//         priority_queue<array<int, 3>, vector<array<int, 3>>, greater<>> pq;
//         pq.push({grid[0][0], 0, 0});
//         while(!pq.empty()){
//             auto [cost, r, c] = pq.top();
//             pq.pop();
//             if(cost > dist[r][c])
//                 continue;
//             if(r == n-1 && c == n-1){
//                 return cost;
//             }
//             for(const auto& [dr,dc]: dirs){
//                 int nr = r+dr, nc = c+ dc;
//                 if(nr<0 || nr==n || nc <0 || nc == n)
//                     continue;
//                 int newCost = max(cost, grid[nr][nc]);
//                 if(newCost< dist[nr][nc]){
//                     dist[nr][nc] = newCost;
//                 pq.push({newCost, nr,nc});
//                 }
//             }
//         }
//         return -1;
//     }
// };


class Solution {
public:
    int swimInWater(vector<vector<int>>& grid) {
        int n = grid.size();
        if (n == 1) return grid[0][0];

        static constexpr int dirs[4][2] = {{0, 1}, {1, 0}, {-1, 0}, {0, -1}};
        vector<vector<uint8_t>> visited(n, vector<uint8_t>(n, 0));
        priority_queue<array<int, 3>, vector<array<int, 3>>, greater<>> pq;

        visited[0][0] = 1;
        pq.push({grid[0][0], 0, 0});

        while (!pq.empty()) {
            auto [cost, r, c] = pq.top();
            pq.pop();

            for (const auto& [dr, dc] : dirs) {
                int nr = r + dr, nc = c + dc;
                if (nr < 0 || nr >= n || nc < 0 || nc >= n || visited[nr][nc])
                    continue;

                int newCost = max(cost, grid[nr][nc]);
                // 一旦触达终点，由于最小堆的单调性，newCost 就是最终答案，直接返回
                if (nr == n - 1 && nc == n - 1) return newCost;

                visited[nr][nc] = 1;
                pq.push({newCost, nr, nc});
            }
        }
        return -1;
    }
};
