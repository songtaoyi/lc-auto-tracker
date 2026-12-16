class Solution {
public:
    void solve(vector<vector<char>>& board) {
        int rows = static_cast<int>(board.size());
        int cols = static_cast<int>(board[0].size());

        for (int i = 0; i < rows; ++i) {
            if (board[i][0] == 'O') {
                board[i][0] = 'P';
                remarkNotSurround(i, 0, rows, cols, board);
            }
            if (board[i][cols-1] == 'O') {
                board[i][cols-1] = 'P';
                remarkNotSurround(i, cols-1, rows, cols, board);
            }
        }

        for (int i = 1; i < cols; ++i) {
            if (board[0][i] == 'O') {
                board[0][i] = 'P';
                remarkNotSurround(0, i, rows, cols, board);
            }
            if (board[rows-1][i] == 'O') {
                board[rows-1][i] = 'P';
                remarkNotSurround(rows-1, i, rows, cols, board);
            }
        }

        for (int i = 0; i < rows; ++i) {
            for (int j = 0; j < cols; ++j) {
                if(board[i][j] == 'O')
                    board[i][j] = 'X';
                else if(board[i][j] == 'P')
                    board[i][j] = 'O';
            }
        }



    }

private:
    static constexpr int newCell[4][2] = {{1, 0}, {-1, 0}, {0, -1}, {0, 1}};
    void remarkNotSurround(int row, int col, int rowNums, int colNums,
                           vector<vector<char>>& board) {    
        for (auto& ncell : newCell) {
            int nr = ncell[0] + row;
            int nc = ncell[1] + col;
            if (nr >= 0 && nc >= 0 && nr < rowNums && nc < colNums &&
                board[nr][nc] == 'O') {
                board[nr][nc] = 'P';
                remarkNotSurround(nr, nc, rowNums, colNums, board);
            }
        }
    }
};