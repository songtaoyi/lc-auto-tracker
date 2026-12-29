/*
进阶思路：如果面试官问“矩阵极大、怕递归爆栈怎么办？”
可以改成拓扑排序 + BFS（Kahn 算法）：把严格递增看成有向边，统计每个格子的出度（四周有多少个比它大的邻居）。把出度为 0（局部最大值）的格子全塞进队列，按层剥洋葱，一共剥了多少层就是最长递增路径的长度。完全没有递归开销。

*/
class Solution {
public:
    int longestIncreasingPath(vector<vector<int>>& matrix) {
        if (matrix.empty() || matrix[0].empty()) return 0;
        vector<vector<int>> memo(matrix.size(),
                                 vector<int>(matrix[0].size(), -1));
        int ans = 1;
        for (int i = 0; i < matrix.size(); ++i) {
            for (int j = 0; j < matrix[0].size(); ++j) {
                int curr = dfs(i, j, memo, matrix);
                ans = max(curr, ans);
            }
        }
        return ans;
    }

private:
    static constexpr int DIRS[4][2] = {{-1, 0}, {0, -1}, {1, 0}, {0, 1}};
    int dfs(int row, int col, vector<vector<int>>& memo,
            vector<vector<int>>& matrix) {
        if (memo[row][col] != -1)
            return memo[row][col];
        int ans = 1;
        for (const auto& [rd, cd] : DIRS) {
            int newRow = row + rd;
            int newCol = col + cd;
            if (newRow >= 0 && newRow < matrix.size() && newCol >= 0 &&
                newCol < matrix[0].size() &&
                matrix[newRow][newCol] > matrix[row][col]) {
                    int curr = dfs(newRow, newCol, memo, matrix) + 1;
                    ans = max(ans, curr);
            }
        }
        memo[row][col] = ans;
        return ans;
    }
};