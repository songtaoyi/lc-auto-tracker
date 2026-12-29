class Solution {
public:
    int longestIncreasingPath(vector<vector<int>>& matrix) {
        vector<vector<int>> memo(matrix.size(),
                                 vector<int>(matrix[0].size(), -1));
        vector<vector<bool>> visited(matrix.size(),
                                     vector<bool>(matrix[0].size(), false));
        int ans = 1;
        for (int i = 0; i < matrix.size(); ++i) {
            for (int j = 0; j < matrix[0].size(); ++j) {
                int curr = dfs(i, j, memo, matrix, visited);
                ans = max(curr, ans);
            }
        }
        return ans;
    }

private:
    static constexpr int DIRS[4][2] = {{-1, 0}, {0, -1}, {1, 0}, {0, 1}};
    int dfs(int row, int col, vector<vector<int>>& memo,
            vector<vector<int>>& matrix, vector<vector<bool>>& visited) {
        if (memo[row][col] != -1)
            return memo[row][col];
        visited[row][col] = true;
        int ans = 1;
        for (const auto& [rd, cd] : DIRS) {
            int newRow = row + rd;
            int newCol = col + cd;
            if (newRow >= 0 && newRow < matrix.size() && newCol >= 0 &&
                newCol < matrix[0].size() &&
                matrix[newRow][newCol] > matrix[row][col]) {
                    int curr = dfs(newRow, newCol, memo, matrix, visited) + 1;
                    ans = max(ans, curr);
            }
        }
        memo[row][col] = ans;
        return ans;
    }
};