class Solution {
public:
    void solve(vector<vector<char>>& board) {
        int rows = static_cast<int>(board.size());
        int cols = static_cast<int>(board[0].size());

        for (int i = 0; i < rows; ++i) {
            dfs(i, 0, rows, cols, board);
            dfs(i, cols - 1, rows, cols, board);
        }
        for (int j = 1; j < cols - 1; ++j) {
            dfs(0, j, rows, cols, board);
            dfs(rows - 1, j, rows, cols, board);
        }

        for (int i = 0; i < rows; ++i) {
            for (int j = 0; j < cols; ++j) {
                if (board[i][j] == 'O') {
                    board[i][j] = 'X';
                } else if (board[i][j] == 'P') {
                    board[i][j] = 'O';
                }
            }
        }
    }

private:
    static constexpr int kDirs[4][2] = {{1, 0}, {-1, 0}, {0, -1}, {0, 1}};

    void dfs(int r, int c, int rows, int cols, vector<vector<char>>& board) {
        if (r < 0 || c < 0 || r >= rows || c >= cols || board[r][c] != 'O') {
            return;
        }
        board[r][c] = 'P';
        for (const auto& [dr, dc] : kDirs) {
            dfs(r + dr, c + dc, rows, cols, board);
        }
    }
};