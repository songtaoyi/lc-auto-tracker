class Solution {
public:
    int evalRPN(vector<string>& tokens) {

        stack<int> numberStack;
        for (int i = 0; i < tokens.size(); ++i) {
            switch (tokens[i][0]) {
            case '+': {
                int num2 = numberStack.top();
                numberStack.pop();
                int num1 = numberStack.top();
                numberStack.pop();
                numberStack.push(num1 + num2);
                break;
            }
            case '-': {
                if (tokens[i].size() == 1) {
                    int num2 = numberStack.top();
                    numberStack.pop();
                    int num1 = numberStack.top();
                    numberStack.pop();
                    numberStack.push(num1 - num2);
                } else {
                    numberStack.push(stoi(tokens[i]));
                }
                break;
            }
            case '*': {
                int num2 = numberStack.top();
                numberStack.pop();
                int num1 = numberStack.top();
                numberStack.pop();
                numberStack.push(num1 * num2);
                break;
            }
            case '/': {
                int num2 = numberStack.top();
                numberStack.pop();
                int num1 = numberStack.top();
                numberStack.pop();
                numberStack.push(num1 / num2);
                break;
            }
            default: {
                numberStack.push(stoi(tokens[i]));
            }
            };
        }

        return numberStack.top();
    }
};