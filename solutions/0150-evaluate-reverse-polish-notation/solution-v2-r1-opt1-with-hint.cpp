class Solution {
public:
    int evalRPN(vector<string>& tokens) {
        stack<int> stk;
        auto calc = [&](auto op) {
            int num2 = stk.top(); stk.pop();
            int num1 = stk.top(); stk.pop();
            stk.push(op(num1, num2));
        };

        for (const string& tok : tokens) {
            if (tok == "+") {
                calc([](int a, int b) { return a + b; });
            } else if (tok == "-") {
                calc([](int a, int b) { return a - b; });
            } else if (tok == "*") {
                calc([](int a, int b) { return a * b; });
            } else if (tok == "/") {
                calc([](int a, int b) { return a / b; });
            } else {
                stk.push(stoi(tok));
            }
        }
        return stk.top();
    }
};