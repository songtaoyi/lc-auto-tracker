class Solution {
public:
    vector<vector<string>> solveNQueens(int n) {
        vector<vector<string>> ans;
        vector<int> queenCols(n);
        string base(n, '.');
        // 三个 int 参数分别是：cols（列）、diag1（主对角线）、diag2（副对角线）
        dfs(0, n, 0, 0, 0, queenCols, base, ans);
        return ans;
    }

private:
    void dfs(int row, int n, int cols, int diag1, int diag2,
             vector<int>& queenCols, string& base, vector<vector<string>>& ans) {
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

        // 1. 算出当前行所有“可以放皇后”的位置（1 表示可用，0 表示被攻击）
        // ((1 << n) - 1) 是一个低 n 位全为 1 的掩码
        int available = ((1 << n) - 1) & ~(cols | diag1 | diag2);

        // 2. 每次只取出最右边的一个 1（即一个合法列），直到没有可用位置
        while (available != 0) {
            int bit = available & -available;        // lowbit：只保留最低位的 1
            int col = __builtin_ctz(bit);            // 算出这个 1 在第几位（即列号）
            available &= available - 1;              // 去掉这个最低位的 1

            queenCols[row] = col;
            // 进入下一行时：
            // - cols 加上当前列
            // - diag1（主对角线，向右下走）整体右移 1 位
            // - diag2（副对角线，向左下走）整体左移 1 位
            dfs(row + 1, n,
                cols | bit,
                (diag1 | bit) >> 1,
                (diag2 | bit) << 1,
                queenCols, base, ans);
        }
    }
};
