class Solution {
public:
    vector<vector<string>> solveNQueens(int n) {
        vector<vector<string>> ans;
        vector<int> queenCols(n); // 直接定长，用 row 下标覆盖，省去 push/pop
        vector<uint8_t> cols(n, 0);
        vector<uint8_t> diag1(2 * n - 1, 0); // 主对角线: row - col + n - 1
        vector<uint8_t> diag2(2 * n - 1, 0); // 副对角线: row + col
        string base(n, '.');

        dfs(0, n, queenCols, cols, diag1, diag2, base, ans);
        return ans;
    }

private:
    void dfs(int row, int n, vector<int>& queenCols,
             vector<uint8_t>& cols, vector<uint8_t>& diag1, vector<uint8_t>& diag2,
             string& base, vector<vector<string>>& ans) {
        if (row == n) {
            vector<string> board;
            board.reserve(n);
            for (int r = 0; r < n; ++r) {
                base[queenCols[r]] = 'Q';
                board.emplace_back(base);
                base[queenCols[r]] = '.';
            }
            ans.emplace_back(std::move(board));
            return;
        }

        for (int col = 0; col < n; ++col) {
            int d1 = row - col + n - 1;
            int d2 = row + col;
            if (cols[col] || diag1[d1] || diag2[d2]) continue;

            queenCols[row] = col;
            cols[col] = diag1[d1] = diag2[d2] = 1;
            dfs(row + 1, n, queenCols, cols, diag1, diag2, base, ans);
            cols[col] = diag1[d1] = diag2[d2] = 0;
        }
    }
};
